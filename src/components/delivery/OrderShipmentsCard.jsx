import { useCallback, useEffect, useState } from 'react';
import { Plus, Truck, UserCheck } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import {
  createShipmentRecord,
  fetchOrderShipments,
  formatShipmentStatus,
  generateTrackingCode,
  reassignShipmentRecord,
  updateShipmentStatusRecord,
} from '../../lib/delivery';
import { getAllowedNextShipmentStatuses } from '../../lib/rbac';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Checkbox, Input, Select, Textarea } from '../ui/FormFields';
import { ShipmentTrackingView } from './ShipmentTrackingView';

/**
 * Displays and manages shipments attached to an order inside Admin and Staff order detail views.
 */
export function OrderShipmentsCard({ order, onShipmentChanged }) {
  const { user, hasPermission, isAuthorizedAdmin } = useAuth();
  const toast = useToast();

  const canAssign = isAuthorizedAdmin || hasPermission('delivery.assign');
  const canUpdate = isAuthorizedAdmin || hasPermission('delivery.write') || canAssign;

  const [shipments, setShipments] = useState([]);
  const [staffMembers, setStaffMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    assigned_delivery_staff_id: '',
    tracking_code: '',
    carrier_name: 'Trendzo Fleet',
  });

  const [editTarget, setEditTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('dispatched');
  const [note, setNote] = useState('');
  const [failureReason, setFailureReason] = useState('');
  const [codCollected, setCodCollected] = useState(false);

  const loadShipments = useCallback(async () => {
    if (!supabase || !order?.id) return;
    setLoading(true);
    setLoadError('');
    try {
      const [shipRows, staffRes] = await Promise.all([
        fetchOrderShipments(order.id),
        canAssign ? supabase.rpc('list_active_staff_members') : Promise.resolve({ data: [] }),
      ]);
      setShipments(shipRows);
      setStaffMembers(
        (staffRes.data || []).filter((s) =>
          ['delivery_staff', 'operations_manager', 'order_staff', 'admin', 'super_admin'].includes(
            s.role_code
          )
        )
      );
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [order?.id, canAssign]);

  useEffect(() => {
    loadShipments();
  }, [loadShipments]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!order?.id || !createForm.tracking_code.trim()) return;
    setSaving(true);
    try {
      await createShipmentRecord({
        orderId: order.id,
        assignedStaffId: createForm.assigned_delivery_staff_id || null,
        trackingCode: createForm.tracking_code,
        carrierName: createForm.carrier_name,
        createdBy: user?.id || null,
      });
      toast.success('Shipment created');
      setCreateOpen(false);
      await loadShipments();
      onShipmentChanged?.();
    } catch (err) {
      toast.error('Could not create shipment', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReassign = async (shipmentId, nextStaffId) => {
    setSaving(true);
    try {
      await reassignShipmentRecord({
        shipmentId,
        assignedStaffId: nextStaffId || null,
      });
      toast.success('Delivery staff updated');
      await loadShipments();
    } catch (err) {
      toast.error('Reassignment failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusSave = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await updateShipmentStatusRecord({
        shipmentId: editTarget.id,
        newStatus: nextStatus,
        note,
        failureReason: nextStatus === 'failed_attempt' ? failureReason : '',
        codCollected: nextStatus === 'delivered' ? codCollected : null,
      });
      toast.success('Shipment updated');
      setEditTarget(null);
      await loadShipments();
      onShipmentChanged?.();
    } catch (err) {
      toast.error('Shipment update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const canCreateForOrder =
    canAssign && !['cancelled', 'returned'].includes(String(order?.status || ''));

  return (
    <Card
      title="Shipments & Delivery Tracking"
      subtitle="Dispatch tracking, driver assignment, and live delivery events synced with order status"
      action={
        canCreateForOrder && (
          <Button
            size="sm"
            onClick={() => {
              setCreateForm({
                assigned_delivery_staff_id: '',
                tracking_code: generateTrackingCode(),
                carrier_name: 'Trendzo Fleet',
              });
              setCreateOpen(true);
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Create Shipment
            </span>
          </Button>
        )
      }
    >
      {loading ? (
        <p className="text-xs text-textMuted">Loading shipment details...</p>
      ) : loadError ? (
        <p className="text-xs text-danger">{loadError}</p>
      ) : shipments.length === 0 ? (
        <p className="text-xs text-textMuted">
          No shipment created for this order yet.
          {canCreateForOrder ? ' Click Create Shipment above to dispatch and assign a driver.' : ''}
        </p>
      ) : (
        <div className="space-y-5">
          {shipments.map((ship) => {
            const assignedPerson = staffMembers.find(
              (s) => s.user_id === ship.assigned_delivery_staff_id
            );
            return (
              <div
                key={ship.id}
                className="space-y-4 rounded-xl border border-border bg-surface2/60 p-4"
              >
                <ShipmentTrackingView shipment={ship} events={ship.shipment_events || []} />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  {canAssign ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <UserCheck className="h-3.5 w-3.5 text-textMuted" />
                      <select
                        aria-label={`Assign delivery driver for ${ship.tracking_code}`}
                        value={ship.assigned_delivery_staff_id || ''}
                        disabled={saving}
                        onChange={(e) => handleReassign(ship.id, e.target.value)}
                        className="h-8 rounded-lg border border-border bg-surface1 px-2.5 text-xs text-textPrimary"
                      >
                        <option value="">Unassigned driver</option>
                        {staffMembers.map((s) => (
                          <option key={s.user_id} value={s.user_id}>
                            {s.full_name || s.email} ({s.role_name})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <span className="text-xs text-textMuted">
                      Driver:{' '}
                      {assignedPerson
                        ? assignedPerson.full_name || assignedPerson.email
                        : ship.assigned_delivery_staff_id
                        ? 'Assigned'
                        : 'Unassigned'}
                    </span>
                  )}

                  {canUpdate && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditTarget(ship);
                        setNextStatus(ship.status);
                        setNote(ship.delivery_notes || '');
                        setFailureReason(ship.failure_reason || '');
                        setCodCollected(Boolean(ship.cod_collected));
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Truck className="h-3.5 w-3.5" /> Update Delivery
                      </span>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={`Create Shipment — ${order?.order_number || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="ord-create-shipment-form" loading={saving}>
              Create & Assign
            </Button>
          </>
        }
      >
        <form id="ord-create-shipment-form" onSubmit={handleCreate} className="space-y-4">
          <Select
            id="ocs-driver"
            label="Assign Delivery Staff"
            value={createForm.assigned_delivery_staff_id}
            onChange={(e) =>
              setCreateForm((prev) => ({
                ...prev,
                assigned_delivery_staff_id: e.target.value,
              }))
            }
          >
            <option value="">Unassigned</option>
            {staffMembers.map((s) => (
              <option key={s.user_id} value={s.user_id}>
                {s.full_name || s.email} ({s.role_name})
              </option>
            ))}
          </Select>
          <Input
            id="ocs-track"
            label="Tracking Code"
            required
            value={createForm.tracking_code}
            onChange={(e) =>
              setCreateForm((prev) => ({ ...prev, tracking_code: e.target.value }))
            }
          />
          <Input
            id="ocs-carrier"
            label="Carrier / Fleet"
            value={createForm.carrier_name}
            onChange={(e) =>
              setCreateForm((prev) => ({ ...prev, carrier_name: e.target.value }))
            }
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Update Shipment — ${editTarget?.tracking_code || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="ord-upd-shipment-form" loading={saving}>
              Save Status
            </Button>
          </>
        }
      >
        <form id="ord-upd-shipment-form" onSubmit={handleStatusSave} className="space-y-4">
          <Select
            id="ous-status"
            label="Shipment Status"
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value)}
          >
            {getAllowedNextShipmentStatuses(editTarget?.status).map((s) => (
              <option key={s} value={s}>
                {formatShipmentStatus(s)}
              </option>
            ))}
          </Select>
          {nextStatus === 'failed_attempt' && (
            <Input
              id="ous-failure"
              label="Failure Reason"
              required
              placeholder="e.g. Recipient unavailable, wrong address, door locked"
              value={failureReason}
              onChange={(e) => setFailureReason(e.target.value)}
            />
          )}
          {nextStatus === 'delivered' && (
            <Checkbox
              id="ous-cod"
              label="Mark COD / delivery payment collected"
              description="Updates order payment status to paid if pending."
              checked={codCollected}
              onChange={(e) => setCodCollected(e.target.checked)}
            />
          )}
          <Textarea
            id="ous-note"
            label="Delivery Note / Proof Remark"
            rows={2}
            placeholder="e.g. Handed directly to customer at main gate"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </form>
      </Modal>
    </Card>
  );
}
