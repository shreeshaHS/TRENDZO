import { describe, expect, it } from 'vitest';
import { buildInvoicePdfDocument } from '../invoices';

describe('Tax Invoice Snapshot PDF Generator', () => {
  it('renders a valid PDF document from preserved historical invoice snapshots', () => {
    const doc = buildInvoicePdfDocument({
      id: 'inv-1',
      order_id: 'ord-1',
      invoice_number: 'TRZ/2026-27/00001',
      invoice_date: '2026-12-07',
      subtotal_amount: 1180,
      discount_amount: 0,
      taxable_amount: 1000,
      cgst_total: 90,
      sgst_total: 90,
      igst_total: 0,
      shipping_amount: 0,
      shipping_tax_amount: 0,
      tax_total: 180,
      grand_total: 1180,
      business_snapshot: {
        legal_name: 'Trendzo Commerce',
        gstin: '29ABCDE1234F1Z5',
        state: 'Karnataka',
        terms: 'Subject to Bengaluru jurisdiction.',
      },
      customer_snapshot: {
        full_name: 'Aarav Sharma',
        billing_address: {
          recipient_name: 'Aarav Sharma',
          address_line1: '100 Feet Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560038',
        },
      },
      tax_snapshot: {
        tax_mode: 'inclusive',
        place_of_supply_state: 'Karnataka',
        payment_method: 'razorpay',
        payment_status: 'paid',
        razorpay_payment_id: 'pay_Test12345',
      },
      items_snapshot: [
        {
          product_title: 'Sony WH-1000XM5',
          hsn_sac: '8518',
          quantity: 1,
          taxable_value: 1000,
          gst_rate: 18,
          tax_amount: 180,
          line_total: 1180,
        },
      ],
    }, 'TRZ-20261207-ABC123');

    const output = doc.output();
    expect(output.startsWith('%PDF-')).toBe(true);
    expect(output).toContain('TRZ/2026-27/00001');
  });
});
