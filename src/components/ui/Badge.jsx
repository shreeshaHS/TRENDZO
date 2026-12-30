const TONE_MAP = {
  neutral: 'bg-surface3 text-textSecondary border-border',
  accent: 'bg-accentSoft text-accent border-accent/30',
  success: 'bg-success/15 text-success border-success/30',
  warning: 'bg-warning/15 text-warning border-warning/30',
  danger: 'bg-danger/15 text-danger border-danger/30',
  info: 'bg-info/15 text-info border-info/30',
  gold: 'bg-gold/15 text-gold border-gold/30',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
        TONE_MAP[tone] || TONE_MAP.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function statusToTone(status) {
  switch (String(status || '').toLowerCase()) {
    case 'active':
    case 'approved':
    case 'delivered':
    case 'paid':
    case 'processed':
    case 'issued':
    case 'success':
      return 'success';
    case 'pending':
    case 'packed':
    case 'draft':
    case 'processing':
    case 'confirmed':
    case 'requested':
    case 'partially_refunded':
    case 'credit_note':
    case 'warning':
      return 'warning';
    case 'shipped':
    case 'dispatched':
    case 'in_transit':
    case 'authorized':
    case 'received':
    case 'pickup_scheduled':
    case 'info':
      return 'info';
    case 'out_for_delivery':
      return 'accent';
    case 'inactive':
    case 'archived':
    case 'ignored':
    case 'refunded':
      return 'neutral';
    case 'rejected':
    case 'cancelled':
    case 'failed':
    case 'failed_attempt':
    case 'returned':
    case 'error':
      return 'danger';
    case 'super_admin':
      return 'gold';
    case 'admin':
      return 'accent';
    default:
      return 'neutral';
  }
}
