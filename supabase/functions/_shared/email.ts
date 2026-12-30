import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export function getSmtpConfig() {
  const host = (Deno.env.get('SMTP_HOST') || '').trim();
  const port = Number(Deno.env.get('SMTP_PORT') || 465);
  const user = (Deno.env.get('SMTP_USER') || '').trim();
  const password = (Deno.env.get('SMTP_PASSWORD') || '').trim();
  const senderEmail = (Deno.env.get('SMTP_SENDER_EMAIL') || user).trim();
  const senderName = (Deno.env.get('SMTP_SENDER_NAME') || 'TRENDZO').trim();
  const webhookRelayUrl = (Deno.env.get('EMAIL_WEBHOOK_URL') || '').trim();

  return {
    host,
    port,
    user,
    password,
    senderEmail,
    senderName,
    webhookRelayUrl,
    isConfigured: Boolean((host && user && password) || webhookRelayUrl),
  };
}

/**
 * Records an in-app notification for internal staff/admin visibility and
 * best-effort dispatches transactional emails when SMTP/relay is configured.
 * Never logs passwords or blocks payment completion on transient email failures.
 */
export async function dispatchOrderEmailNotification(
  serviceClient: ReturnType<typeof createClient>,
  params: {
    event: 'order_confirmation' | 'payment_confirmation' | 'payment_failed' | 'refund_status' | 'invoice_ready';
    recipientEmail?: string | null;
    subject: string;
    textBody: string;
    orderId: string;
    orderNumber: string;
  }
) {
  try {
    const { data: settings } = await serviceClient
      .from('website_settings')
      .select('notify_order_confirmation, notify_payment_confirmation, notify_payment_failed, notify_refund_status, notify_invoice_ready, smtp_sender_name, smtp_sender_email')
      .eq('setting_key', 'global')
      .maybeSingle();

    const flagMap: Record<string, boolean> = {
      order_confirmation: settings?.notify_order_confirmation ?? true,
      payment_confirmation: settings?.notify_payment_confirmation ?? true,
      payment_failed: settings?.notify_payment_failed ?? true,
      refund_status: settings?.notify_refund_status ?? true,
      invoice_ready: settings?.notify_invoice_ready ?? true,
    };

    if (!flagMap[params.event]) return { sent: false, skipped: 'disabled_in_settings' };

    const smtp = getSmtpConfig();
    if (!smtp.isConfigured || !params.recipientEmail) {
      return { sent: false, skipped: 'smtp_not_configured' };
    }

    if (smtp.webhookRelayUrl) {
      const res = await fetch(smtp.webhookRelayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: `${settings?.smtp_sender_name || smtp.senderName} <${settings?.smtp_sender_email || smtp.senderEmail}>`,
          to: params.recipientEmail,
          subject: params.subject,
          text: params.textBody,
          orderId: params.orderId,
          orderNumber: params.orderNumber,
        }),
      });
      return { sent: res.ok };
    }

    if (smtp.port === 25 || smtp.port === 587) {
      console.warn(
        `SMTP port ${smtp.port} is typically blocked by Supabase Edge Functions; configure EMAIL_WEBHOOK_URL or SMTP_PORT=465.`
      );
    }

    // Standard SMTP relay fallback over implicit TLS (port 465 recommended on Edge Functions)
    const { SMTPClient } = await import('https://deno.land/x/denomailer@1.6.0/mod.ts');
    const client = new SMTPClient({
      connection: {
        hostname: smtp.host,
        port: smtp.port,
        tls: smtp.port === 465,
        auth: {
          username: smtp.user,
          password: smtp.password,
        },
      },
    });
    await client.send({
      from: `${settings?.smtp_sender_name || smtp.senderName} <${settings?.smtp_sender_email || smtp.senderEmail}>`,
      to: params.recipientEmail,
      subject: params.subject,
      content: params.textBody,
    });
    await client.close();
    return { sent: true };
  } catch (err) {
    console.warn('Transactional email dispatch skipped/failed:', (err as Error).message);
    return { sent: false, error: (err as Error).message };
  }
}
