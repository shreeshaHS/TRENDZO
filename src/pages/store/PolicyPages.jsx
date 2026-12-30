import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileCheck2,
  Headset,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { fetchStorefrontSettings } from '../../features/store/storeService';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

function useStorePolicySettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStorefrontSettings()
      .then(setSettings)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return { settings, loading };
}

function PolicyShell({ icon: Icon, badge, title, subtitle, children }) {
  return (
    <div className="mx-auto max-w-[960px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-border bg-surface1 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accentSoft text-accent">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <Badge tone="accent">{badge}</Badge>
            <h1 className="mt-1 font-display text-2xl font-bold text-textPrimary sm:text-3xl">
              {title}
            </h1>
          </div>
        </div>
        {subtitle && <p className="mt-3 text-sm text-textSecondary">{subtitle}</p>}

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-textSecondary">{children}</div>

        <div className="mt-8 flex flex-wrap gap-3 border-t border-border pt-6">
          <Link to="/shop">
            <Button size="sm">Continue Shopping</Button>
          </Link>
          <Link to="/account/orders">
            <Button size="sm" variant="secondary">
              Go to My Orders
            </Button>
          </Link>
          <Link to="/contact">
            <Button size="sm" variant="ghost">
              Contact Support
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

function SectionBlock({ title, children }) {
  return (
    <section className="rounded-xl border border-border bg-surface2/40 p-5">
      <h2 className="font-display text-base font-bold text-textPrimary">{title}</h2>
      <div className="mt-2 space-y-2 text-xs leading-relaxed text-textSecondary sm:text-sm">
        {children}
      </div>
    </section>
  );
}

export function ReturnPolicyPage() {
  const { settings } = useStorePolicySettings();
  const siteName = settings?.site_name || 'TRENDZO';
  const returnDays = Number(settings?.return_window_days ?? 7);
  const refundDays = Number(settings?.refund_processing_days ?? 5);
  const returnsEnabled = settings?.returns_enabled !== false;

  return (
    <PolicyShell
      icon={RotateCcw}
      badge="Customer Protection"
      title="Return, Cancellation & Refund Policy"
      subtitle={`Transparent return eligibility, cancellation rules, and refund timelines for purchases on ${siteName}.`}
    >
      <SectionBlock title="1. Return Window & Eligibility">
        {returnsEnabled ? (
          <p>
            Delivered products marked returnable may be requested for return within{' '}
            <strong className="text-textPrimary">{returnDays} days</strong> from the date of
            delivery directly from <strong className="text-textPrimary">My Orders</strong>.
          </p>
        ) : (
          <p>
            Self-serve online returns are currently paused. Please reach out to customer support
            for order assistance.
          </p>
        )}
        <p>
          {settings?.return_policy_summary ||
            'Items must be unused, unwashed, and returned in original packaging with intact tags, warranty cards, and accessories.'}
        </p>
      </SectionBlock>

      <SectionBlock title="2. Non-Returnable & Final-Sale Items">
        <ul className="list-disc space-y-1 pl-5">
          <li>Items explicitly marked non-returnable on the product page or order summary.</li>
          <li>Products damaged due to customer misuse, missing serial/IMEI tags, or missing accessories.</li>
          <li>Personal care, innerwear, or opened consumables where hygiene seals are broken (unless delivered damaged or wrong item).</li>
        </ul>
      </SectionBlock>

      <SectionBlock title="3. How to Submit a Return Request">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Sign in and open <Link to="/account/orders" className="text-accent underline">Account → My Orders</Link>.</li>
          <li>Open your delivered order and click <strong className="text-textPrimary">Request Return</strong>.</li>
          <li>Select your reason (damaged, defective, wrong item, size/fit, or quality issue) and submit.</li>
          <li>Our operations team reviews the request, schedules pickup, and inspects the returned parcel upon receipt.</li>
        </ol>
      </SectionBlock>

      <SectionBlock title="4. Refund Processing & Timelines">
        <p>
          Once the returned item passes warehouse inspection, refunds are initiated within{' '}
          <strong className="text-textPrimary">{refundDays} business days</strong>:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-textPrimary">Online Payments (UPI / UPI QR / Cards / NetBanking):</strong>{' '}
            Credited automatically back to your original payment source via Razorpay. Bank/UPI
            settlement typically reflects in 3–7 business days.
          </li>
          <li>
            <strong className="text-textPrimary">Cash on Delivery (COD):</strong>{' '}
            Processed via verified bank/UPI refund payout after pickup confirmation.
          </li>
        </ul>
      </SectionBlock>

      <SectionBlock title="5. Order Cancellations">
        <p>
          Orders that have not yet been dispatched may be cancelled by contacting support with your
          order number. Prepaid cancelled orders receive a full refund to the original payment mode.
        </p>
      </SectionBlock>
    </PolicyShell>
  );
}

export function ShippingPolicyPage() {
  const { settings } = useStorePolicySettings();
  const siteName = settings?.site_name || 'TRENDZO';

  return (
    <PolicyShell
      icon={Truck}
      badge="Pan-India Delivery"
      title="Shipping & Delivery Policy"
      subtitle={`Order dispatch, pincode serviceability, and Cash on Delivery terms for ${siteName}.`}
    >
      <SectionBlock title="1. Serviceable Locations & Pincodes">
        <p>
          We ship across serviceable Indian pincodes. Delivery availability, estimated transit
          days, and Cash on Delivery (COD) eligibility can be verified directly on every product
          page and at checkout before placing an order.
        </p>
      </SectionBlock>

      <SectionBlock title="2. Shipping Charges & Taxes">
        <p>
          Applicable shipping charges (or free-shipping thresholds) are calculated automatically on
          our backend based on your delivery zone, pincode, and order value. Where applicable under
          Indian GST rules, shipping GST is itemized transparently on your checkout summary and
          Tax Invoice.
        </p>
      </SectionBlock>

      <SectionBlock title="3. Shipment Tracking">
        <p>
          Every confirmed shipment receives a tracking ID visible under{' '}
          <Link to="/account/orders" className="text-accent underline">My Orders</Link> with live
          milestone updates from packing through delivery.
        </p>
      </SectionBlock>
    </PolicyShell>
  );
}

export function PrivacyPolicyPage() {
  const { settings } = useStorePolicySettings();
  const siteName = settings?.site_name || 'TRENDZO';
  const legalName = settings?.platform_legal_name || siteName;

  return (
    <PolicyShell
      icon={LockKeyhole}
      badge="Data Protection"
      title="Privacy Policy"
      subtitle={`How ${legalName} collects, uses, and protects your account, order, and payment data.`}
    >
      <SectionBlock title="1. Information We Collect">
        <p>
          We collect only the information required to fulfill your orders and support your account:
          name, email address, phone number, delivery/billing addresses, GSTIN (if provided), and
          order/return history.
        </p>
      </SectionBlock>

      <SectionBlock title="2. Payment Security">
        <p>
          All online payments (UPI, UPI QR, Cards, NetBanking, Wallets) are processed securely via{' '}
          <strong className="text-textPrimary">Razorpay</strong>. {siteName} never stores your
          card numbers, CVV, or UPI PIN on its servers. Every payment is verified server-side via
          cryptographic signatures and webhooks before confirmation.
        </p>
      </SectionBlock>

      <SectionBlock title="3. Data Access & Privacy Requests">
        <p>
          You can view and manage your profile and saved addresses anytime from your account. For
          privacy inquiries, contact us at{' '}
          <strong className="text-textPrimary">
            {settings?.support_email || 'our official support email listed on the Contact page'}
          </strong>
          .
        </p>
      </SectionBlock>
    </PolicyShell>
  );
}

export function TermsPage() {
  const { settings } = useStorePolicySettings();
  const siteName = settings?.site_name || 'TRENDZO';
  const legalName = settings?.platform_legal_name || siteName;

  return (
    <PolicyShell
      icon={FileCheck2}
      badge="Terms of Use"
      title="Terms & Conditions"
      subtitle={`Governing terms for browsing and purchasing on ${siteName}.`}
    >
      <SectionBlock title="1. Marketplace Acceptance">
        <p>
          By accessing or placing an order on {siteName} (operated by {legalName}), you agree to
          provide accurate account, delivery, and contact information and comply with applicable
          Indian laws.
        </p>
      </SectionBlock>

      <SectionBlock title="2. Pricing, GST & Invoicing">
        <p>
          All prices are listed in Indian Rupees (INR). Applicable CGST/SGST or IGST is computed
          server-side according to registered business location and delivery place of supply. Tax
          invoices are issued digitally under your order details.
        </p>
      </SectionBlock>

      <SectionBlock title="3. Order Verification & Fraud Prevention">
        <p>
          Orders are confirmed only after backend payment verification (or COD eligibility checks).
          {siteName} reserves the right to cancel orders involving pricing anomalies, stock
          unavailability, or suspected unauthorized activity with a full refund of any captured
          payment.
        </p>
      </SectionBlock>
    </PolicyShell>
  );
}

export function ContactPage() {
  const { settings } = useStorePolicySettings();
  const siteName = settings?.site_name || 'TRENDZO';

  return (
    <PolicyShell
      icon={Headset}
      badge="Customer Support"
      title={`Contact ${siteName}`}
      subtitle="Need help with an order, return request, payment verification, or GST invoice?"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface2/50 p-5">
          <div className="flex items-center gap-2 text-textPrimary font-semibold">
            <Mail className="h-4 w-4 text-accent" /> Support Email
          </div>
          <p className="mt-2 text-sm text-textSecondary">
            {settings?.support_email ? (
              <a href={`mailto:${settings.support_email}`} className="text-accent hover:underline">
                {settings.support_email}
              </a>
            ) : (
              'Support email can be configured in Admin → Website Settings.'
            )}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface2/50 p-5">
          <div className="flex items-center gap-2 text-textPrimary font-semibold">
            <Phone className="h-4 w-4 text-accent" /> Support Phone
          </div>
          <p className="mt-2 text-sm text-textSecondary">
            {settings?.support_phone || 'Support phone can be configured in Admin → Website Settings.'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface2/50 p-5 sm:col-span-2">
          <div className="flex items-center gap-2 text-textPrimary font-semibold">
            <MapPin className="h-4 w-4 text-accent" /> Registered Business Information
          </div>
          <div className="mt-2 space-y-1 text-sm text-textSecondary">
            <p>
              <strong className="text-textPrimary">Legal Name:</strong>{' '}
              {settings?.platform_legal_name || siteName}
            </p>
            {settings?.platform_gstin && (
              <p className="font-mono text-xs">
                <strong className="text-textPrimary">GSTIN:</strong> {settings.platform_gstin}
              </p>
            )}
            {settings?.platform_address && (
              <p>
                <strong className="text-textPrimary">Address:</strong> {settings.platform_address}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-border bg-surface2/30 p-4 text-xs text-textSecondary">
        <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
        <span>
          For faster resolution on an existing purchase, include your <strong className="text-textPrimary">Order Number</strong> or submit a return directly from{' '}
          <Link to="/account/orders" className="text-accent underline">My Orders</Link>.
        </span>
      </div>
    </PolicyShell>
  );
}
