import { AlertTriangle, CheckCircle2, Clock, PackageCheck, RotateCcw, Truck } from 'lucide-react';
import { DELIVERY_PROGRESS_STEPS } from '../../lib/rbac';
import { formatShipmentStatus } from '../../lib/delivery';
import { formatDateTime } from '../../lib/formatters';
import { Badge, statusToTone } from '../ui/Badge';

/**
 * Shared visual delivery progress stepper and shipment event timeline.
 */
export function ShipmentTrackingView({ shipment, events = [], compact = false }) {
  if (!shipment) return null;

  const status = shipment.shipment_status || shipment.status || 'pending';
  const isFailure = status === 'failed_attempt';
  const isReturned = status === 'returned';
  const activeStepIdx = DELIVERY_PROGRESS_STEPS.indexOf(status);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="h-4 w-4 text-accent" />
          <span className="font-mono text-xs font-bold text-accent">{shipment.tracking_code}</span>
          <span className="text-xs text-textMuted">· {shipment.carrier_name || 'Trendzo Fleet'}</span>
        </div>
        <Badge tone={statusToTone(status)}>{formatShipmentStatus(status)}</Badge>
      </div>

      {/* Stepper */}
      {!compact && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {DELIVERY_PROGRESS_STEPS.map((step, idx) => {
            const reached = !isReturned && activeStepIdx >= idx;
            const current = !isReturned && !isFailure && activeStepIdx === idx;
            return (
              <div
                key={step}
                className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                  current
                    ? 'border-accent bg-accentSoft text-accent'
                    : reached
                    ? 'border-success/40 bg-success/10 text-success'
                    : 'border-border bg-surface2 text-textMuted'
                }`}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide">
                  {formatShipmentStatus(step)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {isFailure && (
        <div className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Delivery attempt failed</p>
            {(shipment.failure_reason || shipment.delivery_notes) && (
              <p className="mt-0.5">{shipment.failure_reason || shipment.delivery_notes}</p>
            )}
          </div>
        </div>
      )}

      {isReturned && (
        <div className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          <RotateCcw className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Shipment returned to warehouse.</span>
        </div>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-textSecondary">
        {shipment.dispatched_at && (
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-textMuted" />
            Dispatched: {formatDateTime(shipment.dispatched_at)}
          </span>
        )}
        {shipment.delivered_at && (
          <span className="inline-flex items-center gap-1 text-success">
            <PackageCheck className="h-3.5 w-3.5" />
            Delivered: {formatDateTime(shipment.delivered_at)}
          </span>
        )}
        {shipment.cod_collected && (
          <span className="inline-flex items-center gap-1 text-success">
            <CheckCircle2 className="h-3.5 w-3.5" />
            COD Payment Collected
          </span>
        )}
      </div>

      {(shipment.proof_note || shipment.delivery_notes) && !isFailure && (
        <p className="rounded-lg border border-border bg-surface2 px-3 py-2 text-xs text-textSecondary">
          <span className="font-semibold text-textPrimary">Delivery Note: </span>
          {shipment.proof_note || shipment.delivery_notes}
        </p>
      )}

      {/* Chronological Event Timeline */}
      {events.length > 0 && (
        <ul className="space-y-2 border-l-2 border-border pl-3">
          {events.map((ev) => (
            <li key={ev.id} className="text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={statusToTone(ev.to_status)}>{formatShipmentStatus(ev.to_status)}</Badge>
                <span className="text-[11px] text-textMuted">{formatDateTime(ev.created_at)}</span>
              </div>
              {ev.note && <p className="mt-1 text-textSecondary">{ev.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
