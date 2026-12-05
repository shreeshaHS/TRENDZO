import { useCallback, useEffect, useState } from 'react';
import { Plus, Truck } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { SHIPMENT_STATUSES } from '../../lib/rbac';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { DataTable } from '../../components/ui/DataTable';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select, Textarea } from '../../components/ui/FormFields';

export function StaffDeliveriesPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('delivery.write');
  const canAssign = hasPermission('delivery.assign');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [orders, setOrders] = useState([]);
  const [deliveryStaff, setDeliveryStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [updateTarget, setUpdateTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('dispatched');
  const [deliveryNote, setDeliveryNote] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    order_id: '',
    assigned_delivery_staff_id: '',
    tracking_code: '',
    carrier_name: 'Trenzo Fleet',
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [delivRes, ordRes, staffRes] = await Promise.all([
        supabase.rpc('get_my_assigned_deliveries'),
        canAssign
          ? supabase
              .from('orders')
              .select('id, order_number, status')
              .in('status', ['confirmed', 'processing', 'shipped'])
              .order('placed_at', { ascending: false })
              .limit(50)
          : Promise.resolve({ data: [] }),
        canAssign ? supabase.rpc('list_active_staff_members') : Promise.resolve({ data: [] }),
      ]);
      if (delivRes.error) throw delivRes.error;
      setRows(delivRes.data || []);
      setOrders(ordRes.data || []);
      setDeliveryStaff(
        (staffRes.data || []).filter((s) => s.role_code === 'delivery_staff' || s.role_code === 'operations_manager')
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

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!updateTarget || !canWrite) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.rpc('update_shipment_status_safe', {
        p_shipment_id: updateTarget.shipment_id,
        p_new_status: nextStatus,
        p_note: deliveryNote.trim() || null,
      });
      if (err) throw err;
      toast.success('Delivery status updated');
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
      const { data: created, error: err } = await supabase
        .from('shipments')
        .insert({
          order_id: createForm.order_id,
          assigned_delivery_staff_id: createForm.assigned_delivery_staff_id || null,
          tracking_code: createForm.tracking_code.trim().toUpperCase(),
          carrier_name: createForm.carrier_name.trim() || 'Trenzo Fleet',
          created_by: user?.id || null,
        })
        .select('id')
        .single();
      if (err) throw err;

      if (createForm.assigned_delivery_staff_id) {
        await supabase.from('notifications').insert({
          recipient_user_id: createForm.assigned_delivery_staff_id,
          title: 'Delivery Assigned',
          message: `Shipment ${createForm.tracking_code.trim().toUpperCase()} assigned to you.`,
          severity: 'info',
          entity_type: 'shipment',
          entity_id: created.id,
          action_url: '/staff/deliveries',
        });
      }

      toast.success('Shipment created & assigned');
      setCreateOpen(false);
      setCreateForm({ order_id: '', assigned_delivery_staff_id: '', tracking_code: '', carrier_name: 'Trenzo Fleet' });
      loadData();
    } catch (err) {
      toast.error('Failed to create shipment', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'tracking',
      label: 'Shipment / Order',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-bold text-accent">{r.tracking_code}</p>
          <p className="text-xs text-textSecondary">Order: {r.order_number}</p>
        </div>
      ),
    },
    {
      key: 'recipient',
      label: 'Delivery Contact & Address',
      render: (r) => {
        const a = r.delivery_address || {};
        return (
          <div className="text-xs">
            <p className="font-semibold text-textPrimary">
              {r.recipient_name || 'Recipient'} {r.recipient_phone ? `· ${r.recipient_phone}` : ''}
            </p>
            <p className="text-textMuted">
              {[a.address_line1, a.city, a.state, a.pincode].filter(Boolean).join(', ') || '—'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'shipment_status',
      label: 'Status',
      render: (r) => (
        <Badge tone={statusToTone(r.shipment_status === 'delivered' ? 'delivered' : 'info')}>
          {r.shipment_status.replace(/_/g, ' ')}
        </Badge>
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
      render: (r) =>
        canWrite ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setUpdateTarget(r);
              setNextStatus(r.shipment_status);
              setDeliveryNote(r.delivery_notes || '');
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5" /> Update
            </span>
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Delivery & Shipment Queue"
        subtitle="Delivery staff only see shipments explicitly assigned to them, with minimal necessary recipient address."
        actions={
          canAssign && (
            <Button
              onClick={() => {
                setCreateForm({
                  order_id: '',
                  assigned_delivery_staff_id: '',
                  tracking_code: `TRZ-SHP-${Date.now().toString().slice(-6)}`,
                  carrier_name: 'Trenzo Fleet',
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
        rows={rows}
        rowKey="shipment_id"
        loading={loading}
        error={error}
        onRetry={loadData}
        emptyTitle="No assigned deliveries"
        emptyDescription="Shipments assigned to you will appear here."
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
              Save Status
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
            {SHIPMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </Select>
          <Textarea
            id="dl-note"
            label="Delivery Note / Confirmation Remark"
            value={deliveryNote}
            onChange={(e) => setDeliveryNote(e.target.value)}
          />
        </form>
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
            label="Confirmed / Processing Order"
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
