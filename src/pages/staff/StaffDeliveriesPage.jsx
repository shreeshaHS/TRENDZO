import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Eye, Plus, Truck } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import {
  SHIPMENT_STATUSES,
  getAllowedNextShipmentStatuses,
} from '../../lib/rbac';
import {
  createShipmentRecord,
  fetchDeliveriesQueue,
  fetchShipmentEvents,
  formatDeliveryAddress,
  formatShipmentStatus,
  generateTrackingCode,
  reassignShipmentRecord,
  updateShipmentStatusRecord,
} from '../../lib/delivery';
import { formatDateTime, formatINR } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { DataTable } from '../../components/ui/DataTable';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/FormFields';
import { ShipmentTrackingView } from '../../components/delivery/ShipmentTrackingView';

export function StaffDeliveriesPage() {
  const { user, hasPermission, isAuthorizedAdmin } = useAuth();
  const location = useLocation();
  const isAdminView = location.pathname.startsWith('/admin');
  const canWrite = isAuthorizedAdmin || hasPermission('delivery.write');
  const canAssign = isAuthorizedAdmin || hasPermission('delivery.assign');
  const canReadOrders = isAuthorizedAdmin || hasPermission('orders.read');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [orders, setOrders] = useState([]);
  const [deliveryStaff, setDeliveryStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);

  const [updateTarget, setUpdateTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('dispatched');
  const [assigneeId, setAssigneeId] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [failureReason, setFailureReason] = useState('');
  const [codCollected, setCodCollected] = useState(false);

  const [timelineTarget, setTimelineTarget] = useState(null);
  const [timelineEvents, setTimelineEvents] = useState([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    order_id: '',
    assigned_delivery_staff_id: '',
    tracking_code: '',
    carrier_name: 'Trendzo Fleet',
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [delivRows, ordRes, staffRes] = await Promise.all([
        fetchDeliveriesQueue(),
        canAssign
          ? supabase
              .from('orders')
              .select('id, order_number, status')
              .in('status', ['pending', 'confirmed', 'processing', 'shipped'])
              .order('placed_at', { ascending: false })
              .limit(60)
          : Promise.resolve({ data: [] }),
        canAssign ? supabase.rpc('list_active_staff_members') : Promise.resolve({ data: [] }),
      ]);
      setRows(delivRows);
      setOrders(ordRes.data || []);
      setDeliveryStaff(
        (staffRes.data || []).filter((s) =>
          ['delivery_staff', 'operations_manager', 'order_staff', 'admin', 'super_admin'].includes(
            s.role_code
          )
        )
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canAssign]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.shipment_status !== statusFilter) return false;
      if (assignedToMeOnly && r.assigned_delivery_staff_id !== user?.id) return false;
      if (!q) return true;
      return (
        String(r.tracking_code || '').toLowerCase().includes(q) ||
        String(r.order_number || '').toLowerCase().includes(q) ||
        String(r.recipient_name || '').toLowerCase().includes(q) ||
        String(r.recipient_phone || '').toLowerCase().includes(q) ||
        String(r.delivery_address?.pincode || '').toLowerCase().includes(q) ||
        String(r.delivery_address?.city || '').toLowerCase().includes(q) ||
        String(r.assigned_staff_name || r.assigned_staff_email || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter, assignedToMeOnly, user?.id]);

  const handleOpenTimeline = async (row) => {
    setTimelineTarget(row);
    setTimelineEvents([]);
    setLoadingTimeline(true);
    try {
      const events = await fetchShipmentEvents(row.shipment_id);
      setTimelineEvents(events);
    } catch (err) {
      toast.error('Unable to load tracking timeline', getErrorMessage(err));
    } finally {
      setLoadingTimeline(false);
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!updateTarget) return;
    setSaving(true);
    try {
      const staffChanged =
        canAssign && assigneeId !== (updateTarget.assigned_delivery_staff_id || '');

      if (staffChanged) {
        await reassignShipmentRecord({
          shipmentId: updateTarget.shipment_id,
          assignedStaffId: assigneeId || null,
        });
      }

      const statusChanged = nextStatus !== updateTarget.shipment_status;
      const hasNoteOrMeta =
        deliveryNote.trim() !== String(updateTarget.delivery_notes || '').trim() ||
        failureReason.trim() !== String(updateTarget.failure_reason || '').trim() ||
        (nextStatus === 'delivered' && codCollected !== Boolean(updateTarget.cod_collected));

      if (statusChanged || hasNoteOrMeta || !staffChanged) {
        await updateShipmentStatusRecord({
          shipmentId: updateTarget.shipment_id,
          newStatus: nextStatus,
          note: deliveryNote,
          failureReason: nextStatus === 'failed_attempt' ? failureReason : '',
          codCollected: nextStatus === 'delivered' ? codCollected : null,
        });
      }

      toast.success('Delivery updated');
      setUpdateTarget(null);
      loadData();
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateShipment = async (e) => {
    e.preventDefault();
    if (!createForm.order_id || !createForm.tracking_code.trim()) return;
    setSaving(true);
    try {
      await createShipmentRecord({
        orderId: createForm.order_id,
        assignedStaffId: createForm.assigned_delivery_staff_id || null,
        trackingCode: createForm.tracking_code,
        carrierName: createForm.carrier_name,
        createdBy: user?.id || null,
      });

      toast.success('Shipment created & assigned');
      setCreateOpen(false);
      setCreateForm({
        order_id: '',
        assigned_delivery_staff_id: '',
        tracking_code: '',
        carrier_name: 'Trendzo Fleet',
      });
      loadData();
    } catch (err) {
      toast.error('Failed to create shipment', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const orderPathPrefix = isAdminView ? '/admin/orders' : '/staff/orders';

  const columns = [
    {
      key: 'tracking',
      label: 'Shipment / Order',
      render: (r) => (
        <div className="space-y-0.5">
          <p className="font-mono text-xs font-bold text-accent">{r.tracking_code}</p>
          <p className="text-xs text-textSecondary">
            Order:{' '}
            {canReadOrders ? (
              <Link to={`${orderPathPrefix}/${r.order_id}`} className="font-semibold hover:text-accent hover:underline">
                {r.order_number}
              </Link>
            ) : (
              r.order_number
            )}
          </p>
          <p className="text-[11px] text-textMuted">
            {r.carrier_name || 'Trendzo Fleet'}
            {r.grand_total != null ? ` · ${formatINR(r.grand_total)}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'recipient',
      label: 'Delivery Contact & Address',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-textPrimary">
            {r.recipient_name || 'Recipient'} {r.recipient_phone ? `· ${r.recipient_phone}` : ''}
          </p>
          <p className="text-textMuted">{formatDeliveryAddress(r.delivery_address)}</p>
        </div>
      ),
    },
    {
      key: 'driver',
      label: 'Assigned Staff',
      render: (r) => {
        const staffName = r.assigned_staff_name || r.assigned_staff_email;
        return (
          <div className="text-xs">
            {staffName ? (
              <span className="font-medium text-textPrimary">{staffName}</span>
            ) : r.assigned_delivery_staff_id ? (
              <span className="text-textSecondary">Assigned</span>
            ) : (
              <span className="text-textMuted">Unassigned</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'shipment_status',
      label: 'Status',
      render: (r) => (
        <div className="space-y-1">
          <Badge tone={statusToTone(r.shipment_status)}>
            {formatShipmentStatus(r.shipment_status)}
          </Badge>
          {r.cod_collected ? (
            <p className="inline-flex items-center gap-1 text-[11px] text-success">
              <CheckCircle2 className="h-3 w-3" /> COD Paid
            </p>
          ) : r.payment_status && r.payment_status !== 'paid' ? (
            <p className="text-[11px] font-medium text-warning">
              Payment {r.payment_status} ({formatINR(r.grand_total)})
            </p>
          ) : null}
          {r.shipment_status === 'failed_attempt' && r.failure_reason && (
            <p className="text-[11px] text-danger">{r.failure_reason}</p>
          )}
        </div>
      ),
    },
    {
      key: 'updated_at',
      label: 'Updated',
      render: (r) => <span className="text-xs text-textMuted">{formatDateTime(r.updated_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Action',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            aria-label={`View timeline for ${r.tracking_code}`}
            onClick={() => handleOpenTimeline(r)}
          >
            <Eye className="h-4 w-4" />
          </Button>
          {(canWrite || canAssign) && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setUpdateTarget(r);
                setNextStatus(r.shipment_status);
                setAssigneeId(r.assigned_delivery_staff_id || '');
                setDeliveryNote(r.proof_note || r.delivery_notes || '');
                setFailureReason(r.failure_reason || '');
                setCodCollected(Boolean(r.cod_collected));
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5" /> Update
              </span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Delivery & Shipment Queue"
        subtitle={
          canAssign
            ? 'Create, assign, and track shipments end-to-end with automatic order status sync.'
            : 'Delivery staff see shipments assigned to them with minimal necessary recipient address.'
        }
        breadcrumbs={
          isAdminView
            ? [{ label: 'Sales Operations' }, { label: 'Deliveries & Shipments' }]
            : [{ label: 'Deliveries' }]
        }
        actions={
          canAssign && (
            <Button
              onClick={() => {
                setCreateForm({
                  order_id: '',
                  assigned_delivery_staff_id: '',
                  tracking_code: generateTrackingCode(),
                  carrier_name: 'Trendzo Fleet',
                });
                setCreateOpen(true);
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Assign Shipment
              </span>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey="shipment_id"
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search tracking code, order, customer, pincode, or driver..."
        hasActiveFilters={Boolean(search) || statusFilter !== 'all' || assignedToMeOnly}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setAssignedToMeOnly(false);
        }}
        filters={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by shipment status"
              className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
            >
              <option value="all">All Shipment Statuses</option>
              {SHIPMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatShipmentStatus(s)}
                </option>
              ))}
            </select>
            {canAssign && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-textSecondary">
                <input
                  type="checkbox"
                  checked={assignedToMeOnly}
                  onChange={(e) => setAssignedToMeOnly(e.target.checked)}
                  className="accent-accent"
                />
                Assigned to me
              </label>
            )}
          </>
        }
        emptyTitle="No matching deliveries"
        emptyDescription="Shipments matching your filters or assigned to you will appear here."
      />

      <Modal
        open={Boolean(updateTarget)}
        onClose={() => setUpdateTarget(null)}
        title={`Update Delivery — ${updateTarget?.tracking_code || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setUpdateTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="deliv-upd-form" loading={saving}>
              Save Delivery Update
            </Button>
          </>
        }
      >
        <form id="deliv-upd-form" onSubmit={handleUpdateStatus} className="space-y-4">
          <Select
            id="dl-status"
            label="Shipment Status"
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value)}
          >
            {getAllowedNextShipmentStatuses(updateTarget?.shipment_status).map((s) => (
              <option key={s} value={s}>
                {formatShipmentStatus(s)}
              </option>
            ))}
          </Select>

          {canAssign && (
            <Select
              id="dl-assignee"
              label="Assigned Delivery Staff"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {deliveryStaff.map((s) => (
                <option key={s.user_id} value={s.user_id}>
                  {s.full_name || s.email} ({s.role_name})
                </option>
              ))}
            </Select>
          )}

          {nextStatus === 'failed_attempt' && (
            <Input
              id="dl-failure-reason"
              label="Failure Reason"
              required
              placeholder="e.g. Customer unreachable, wrong address, door closed"
              value={failureReason}
              onChange={(e) => setFailureReason(e.target.value)}
            />
          )}

          {nextStatus === 'delivered' && (
            <Checkbox
              id="dl-cod-collected"
              label="COD / payment collected on delivery"
              description="Marks order payment status as paid if still pending."
              checked={codCollected}
              onChange={(e) => setCodCollected(e.target.checked)}
            />
          )}

          <Textarea
            id="dl-note"
            label="Delivery Note / Proof Remark"
            placeholder="e.g. Delivered to recipient at doorstep"
            value={deliveryNote}
            onChange={(e) => setDeliveryNote(e.target.value)}
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(timelineTarget)}
        onClose={() => setTimelineTarget(null)}
        title={`Tracking Timeline — ${timelineTarget?.tracking_code || ''}`}
        subtitle={
          timelineTarget
            ? `Order ${timelineTarget.order_number} · ${formatDeliveryAddress(
                timelineTarget.delivery_address
              )}`
            : ''
        }
        footer={
          <Button variant="secondary" onClick={() => setTimelineTarget(null)}>
            Close
          </Button>
        }
      >
        {loadingTimeline ? (
          <p className="text-xs text-textMuted">Loading tracking events...</p>
        ) : (
          <ShipmentTrackingView shipment={timelineTarget} events={timelineEvents} />
        )}
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create & Assign Shipment"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="deliv-create-form" loading={saving}>
              Assign Shipment
            </Button>
          </>
        }
      >
        <form id="deliv-create-form" onSubmit={handleCreateShipment} className="space-y-4">
          <Select
            id="dc-order"
            label="Order Ready for Dispatch"
            required
            value={createForm.order_id}
            onChange={(e) => setCreateForm({ ...createForm, order_id: e.target.value })}
          >
            <option value="">Select order...</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} ({o.status})
              </option>
            ))}
          </Select>
          <Select
            id="dc-staff"
            label="Assign Delivery Staff"
            value={createForm.assigned_delivery_staff_id}
            onChange={(e) =>
              setCreateForm({ ...createForm, assigned_delivery_staff_id: e.target.value })
            }
          >
            <option value="">Unassigned</option>
            {deliveryStaff.map((s) => (
              <option key={s.user_id} value={s.user_id}>
                {s.full_name || s.email} ({s.role_name})
              </option>
            ))}
          </Select>
          <Input
            id="dc-track"
            label="Tracking Code"
            required
            value={createForm.tracking_code}
            onChange={(e) => setCreateForm({ ...createForm, tracking_code: e.target.value })}
          />
          <Input
            id="dc-carrier"
            label="Carrier / Fleet"
            value={createForm.carrier_name}
            onChange={(e) => setCreateForm({ ...createForm, carrier_name: e.target.value })}
          />
        </form>
      </Modal>
    </div>
  );
}
