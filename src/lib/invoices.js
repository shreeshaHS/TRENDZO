import { jsPDF } from 'jspdf';
import { formatDate } from './formatters';
import { supabase } from './supabase';

function formatInrPlain(amount) {
  const num = Number(amount || 0);
  return `INR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function fetchOrderInvoice(orderId) {
  if (!supabase || !orderId) return null;
  const { data, error } = await supabase
    .from('invoices')
    .select('*, orders(order_number)')
    .eq('order_id', orderId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function generateOrderInvoice(orderId, triggerEvent = 'manual') {
  if (!supabase || !orderId) throw new Error('Order ID is required.');
  const { data, error } = await supabase.rpc('generate_invoice_for_order', {
    p_order_id: orderId,
    p_trigger_event: triggerEvent,
  });
  if (error) throw error;
  return data;
}

/**
 * Generates an immutable Tax Invoice jsPDF document strictly from stored snapshot columns.
 */
export function buildInvoicePdfDocument(invoice, orderNumberOverride = '') {
  if (!invoice) throw new Error('Invoice snapshot record is required.');

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 44;

  const biz = invoice.business_snapshot || {};
  const cust = invoice.customer_snapshot || {};
  const taxMeta = invoice.tax_snapshot || {};
  const items = Array.isArray(invoice.items_snapshot) ? invoice.items_snapshot : [];
  const addr = cust.billing_address || cust.shipping_address || {};
  const orderRef = orderNumberOverride || invoice.orders?.order_number || invoice.order_id || '';

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(biz.legal_name || biz.site_name || 'TRENDZO', margin, y);

  doc.setFontSize(14);
  doc.text('TAX INVOICE', pageWidth - margin, y, { align: 'right' });
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (biz.gstin) {
    doc.text(`GSTIN: ${biz.gstin}`, margin, y);
  } else {
    doc.text('GSTIN: Pending Configuration', margin, y);
  }
  doc.text(`Invoice No: ${invoice.invoice_number}`, pageWidth - margin, y, { align: 'right' });
  y += 13;

  if (biz.pan) {
    doc.text(`PAN: ${biz.pan}`, margin, y);
  }
  doc.text(`Invoice Date: ${formatDate(invoice.invoice_date)}`, pageWidth - margin, y, {
    align: 'right',
  });
  y += 13;

  const bizAddressLine = [biz.address, biz.state].filter(Boolean).join(', ');
  if (bizAddressLine) {
    const wrappedBiz = doc.splitTextToSize(bizAddressLine, 260);
    doc.text(wrappedBiz, margin, y);
  }
  if (orderRef) {
    doc.text(`Order Ref: ${orderRef}`, pageWidth - margin, y, { align: 'right' });
  }
  y += 28;

  doc.setDrawColor(210, 214, 220);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  // Customer & Supply Info
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Bill To / Ship To', margin, y);
  doc.text('Supply & Payment Details', pageWidth / 2 + 20, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(cust.full_name || addr.recipient_name || 'Customer', margin, y);
  doc.text(
    `Place of Supply: ${taxMeta.place_of_supply_state || addr.state || '—'}`,
    pageWidth / 2 + 20,
    y
  );
  y += 13;

  const custAddressText = [
    addr.address_line1,
    addr.address_line2,
    [addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join(', ');
  const wrappedCust = doc.splitTextToSize(custAddressText || 'Address unavailable', 230);
  doc.text(wrappedCust, margin, y);

  doc.text(
    `Tax Mode: ${String(taxMeta.tax_mode || 'inclusive').toUpperCase()}`,
    pageWidth / 2 + 20,
    y
  );
  doc.text(
    `Payment: ${String(taxMeta.payment_method || '—').toUpperCase()} (${taxMeta.payment_status || '—'})`,
    pageWidth / 2 + 20,
    y + 13
  );
  if (taxMeta.razorpay_payment_id) {
    doc.text(`Ref: ${taxMeta.razorpay_payment_id}`, pageWidth / 2 + 20, y + 26);
  }

  y += Math.max(wrappedCust.length * 12, 36) + 16;

  // Line Items Table Header
  doc.setFillColor(242, 244, 247);
  doc.rect(margin, y - 10, pageWidth - margin * 2, 20, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Item & SKU', margin + 4, y + 3);
  doc.text('HSN', margin + 205, y + 3);
  doc.text('Qty', margin + 255, y + 3, { align: 'right' });
  doc.text('Taxable', margin + 320, y + 3, { align: 'right' });
  doc.text('GST %', margin + 365, y + 3, { align: 'right' });
  doc.text('Tax', margin + 430, y + 3, { align: 'right' });
  doc.text('Total', pageWidth - margin - 4, y + 3, { align: 'right' });
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const item of items) {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    const titleLines = doc.splitTextToSize(
      `${item.product_title || 'Item'}${
        item.variant_description ? ` (${item.variant_description})` : ''
      }`,
      190
    );
    doc.text(titleLines, margin + 4, y);
    doc.text(String(item.hsn_sac || '—'), margin + 205, y);
    doc.text(String(item.quantity || 1), margin + 255, y, { align: 'right' });
    doc.text(Number(item.taxable_value || 0).toFixed(2), margin + 320, y, { align: 'right' });
    doc.text(`${Number(item.gst_rate || 0)}%`, margin + 365, y, { align: 'right' });
    doc.text(Number(item.tax_amount || 0).toFixed(2), margin + 430, y, { align: 'right' });
    doc.text(Number(item.line_total || 0).toFixed(2), pageWidth - margin - 4, y, {
      align: 'right',
    });
    y += Math.max(titleLines.length * 11, 14) + 6;
    doc.setDrawColor(235, 238, 242);
    doc.line(margin, y - 3, pageWidth - margin, y - 3);
  }

  y += 12;
  const summaryXLabel = pageWidth - margin - 180;
  const summaryXVal = pageWidth - margin - 4;

  const summaryRows = [
    ['Item Subtotal', formatInrPlain(invoice.subtotal_amount)],
    ...(Number(invoice.discount_amount) > 0
      ? [['Discount', `-${formatInrPlain(invoice.discount_amount)}`]]
      : []),
    ['Taxable Value', formatInrPlain(invoice.taxable_amount)],
    ...(Number(invoice.cgst_total) > 0 ? [['CGST', formatInrPlain(invoice.cgst_total)]] : []),
    ...(Number(invoice.sgst_total) > 0 ? [['SGST', formatInrPlain(invoice.sgst_total)]] : []),
    ...(Number(invoice.igst_total) > 0 ? [['IGST', formatInrPlain(invoice.igst_total)]] : []),
    ['Shipping Charges', formatInrPlain(invoice.shipping_amount)],
    ...(Number(invoice.shipping_tax_amount) > 0
      ? [['Shipping GST', formatInrPlain(invoice.shipping_tax_amount)]]
      : []),
    ['Total Tax', formatInrPlain(invoice.tax_total)],
  ];

  doc.setFontSize(9);
  for (const [label, val] of summaryRows) {
    doc.setFont('helvetica', 'normal');
    doc.text(label, summaryXLabel, y);
    doc.text(val, summaryXVal, y, { align: 'right' });
    y += 14;
  }

  doc.setDrawColor(180, 185, 195);
  doc.line(summaryXLabel, y - 6, pageWidth - margin, y - 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Grand Total', summaryXLabel, y + 8);
  doc.text(formatInrPlain(invoice.grand_total), summaryXVal, y + 8, { align: 'right' });
  y += 32;

  if (biz.terms) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 105, 115);
    const wrappedTerms = doc.splitTextToSize(`Declaration: ${biz.terms}`, pageWidth - margin * 2);
    doc.text(wrappedTerms, margin, y);
  }

  return doc;
}

export function downloadInvoicePdf(invoice, orderNumberOverride = '') {
  const doc = buildInvoicePdfDocument(invoice, orderNumberOverride);
  const safeName = String(invoice.invoice_number || 'trendzo-invoice').replace(/[^A-Za-z0-9_-]+/g, '-');
  doc.save(`${safeName}.pdf`);
}
