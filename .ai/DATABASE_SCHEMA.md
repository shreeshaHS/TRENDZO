# DATABASE_SCHEMA.md

> **Status:**
> - `database_setup.sql` (Phase 1) — **Executed & Verified Live**
> - `database_phase2_migration.sql` (Phase 2 Customer Storefront) — **Executed & Verified Live**
> - `database_phase3_migration.sql` (Phase 3 Staff Operations & RBAC) — **Executed & Verified Live**
> - `database_phase4_delivery_migration.sql` (Phase 4 Delivery Sync & Customer Tracking) — **Executed & Verified Live**
> - `database_phase5_payments_gst_invoices.sql` (Phase 5 Razorpay Payments, GST Engine, Invoices & Settings) — **CREATED / PENDING OWNER EXECUTION**
> **Last Updated:** 2026-12-07

---

## Phase 5 Schema Additions (`database_phase5_payments_gst_invoices.sql`)

Non-destructive additive migration extending existing tables and adding missing financial entities:

1. **Extended Existing Tables:**
   - `public.orders`: Added `payment_method` (`razorpay | cod`), `razorpay_order_id`, `razorpay_payment_id`, `paid_at`, `tax_mode` (`inclusive | exclusive`), `taxable_amount`, `cgst_total`, `sgst_total`, `igst_total`, `shipping_tax_amount`, `business_state_snapshot`, `place_of_supply_state`, `stock_state` (`reserved | deducted | released`), `cod_collected_by`, `cod_collected_at`.
   - `public.order_items`: Added `taxable_value`, `tax_mode_snapshot`.
   - `public.website_settings`: Added structured business identity (`platform_state`, `platform_state_code`, `platform_pan`), GST & invoice config (`gst_pricing_mode`, `shipping_tax_enabled`, `shipping_gst_rate`, `shipping_sac_code`, `invoice_prefix`, `invoice_next_seq`, `invoice_fy_aware`, `invoice_generation_event`, `invoice_terms`), non-secret gateway/COD settings (`razorpay_enabled`, `razorpay_mode`, `razorpay_key_id_public`, `razorpay_secret_configured`, `razorpay_webhook_configured`, `cod_enabled`, `auto_confirm_paid_orders`, `supported_payment_methods`), and non-secret SMTP/notification config (`smtp_provider`, `smtp_host`, `smtp_port`, `smtp_sender_name`, `smtp_sender_email`, `smtp_secret_configured`, notification flags).

2. **New Financial & Invoice Tables (RLS-Protected):**
   - `public.payments` (`provider`, unique `razorpay_order_id`, unique `razorpay_payment_id`, `amount`, `refunded_amount`, `status`, `signature_verified`, `captured_at`, `provider_metadata`).
   - `public.payment_attempts` (unique `(order_id, attempt_number)` tracking retries and failure codes).
   - `public.refunds` (linked to `payments` & `orders`, unique `razorpay_refund_id`, partial/full refund tracking).
   - `public.webhook_events` (unique `(provider, provider_event_id)` idempotency & retry audit).
   - `public.invoices` (unique `order_id`, unique sequential `invoice_number`, Indian FY, immutable JSONB `business_snapshot`, `customer_snapshot`, `items_snapshot`, `tax_snapshot`, protected by `protect_invoice_snapshots()` trigger).

3. **Trusted Transactional Functions & Permissions:**
   - Seeded `payments.read`, `payments.refund`, `invoices.read`, `invoices.write`.
   - Added `get_indian_financial_year()`, `calculate_order_pricing_preview()`, `generate_invoice_for_order()`, updated `place_customer_order()`, `update_order_status_safe()`, `update_shipment_status_safe()`, and added `service_role`-restricted `confirm_razorpay_payment_tx()`, `mark_razorpay_payment_failed_tx()`, `apply_refund_tx()`.
