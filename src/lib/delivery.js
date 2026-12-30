import { supabase } from './supabase';

export function formatShipmentStatus(status) {
  return String(status || 'pending').replace(/_/g, ' ');
}

export function formatDeliveryAddress(address) {
  if (!address || typeof address !== 'object') return '—';
  const parts = [
    address.address_line1,
    address.address_line2,
    address.city,
    address.state,
    address.pincode,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : '—';
}

export function generateTrackingCode() {
  return `TRZ-SHP-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
}

function isMissingRpcError(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

export async function fetchDeliveriesQueue() {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_my_assigned_deliveries');
  if (error) throw error;
  return data || [];
}

export async function fetchShipmentEvents(shipmentId) {
  if (!supabase || !shipmentId) return [];
  const { data, error } = await supabase
    .from('shipment_events')
    .select('*')
    .eq('shipment_id', shipmentId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchOrderShipments(orderId) {
  if (!supabase || !orderId) return [];
  const { data, error } = await supabase
    .from('shipments')
    .select('*, shipment_events(*)')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((ship) => ({
    ...ship,
    shipment_events: [...(ship.shipment_events || [])].sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at)
    ),
  }));
}

export async function createShipmentRecord({
  orderId,
  assignedStaffId = null,
  trackingCode = '',
  carrierName = 'Trendzo Fleet',
  createdBy = null,
}) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const cleanTrack = (trackingCode || generateTrackingCode()).trim().toUpperCase();
  const cleanCarrier = carrierName?.trim() || 'Trendzo Fleet';
  const cleanStaff = assignedStaffId || null;

  const { data: rpcData, error: rpcErr } = await supabase.rpc('create_shipment_safe', {
    p_order_id: orderId,
    p_assigned_delivery_staff_id: cleanStaff,
    p_tracking_code: cleanTrack,
    p_carrier_name: cleanCarrier,
  });

  if (!rpcErr) return rpcData;
  if (!isMissingRpcError(rpcErr)) throw rpcErr;

  // Fallback for Phase 3 DB installations before Phase 4 migration runs
  const { data: created, error: insertErr } = await supabase
    .from('shipments')
    .insert({
      order_id: orderId,
      assigned_delivery_staff_id: cleanStaff,
      tracking_code: cleanTrack,
      carrier_name: cleanCarrier,
      created_by: createdBy,
    })
    .select('*')
    .single();
  if (insertErr) throw insertErr;

  if (cleanStaff) {
    await supabase.from('notifications').insert({
      recipient_user_id: cleanStaff,
      title: 'Delivery Assigned',
      message: `Shipment ${cleanTrack} assigned to you.`,
      severity: 'info',
      entity_type: 'shipment',
      entity_id: created.id,
      action_url: '/staff/deliveries',
    });
  }

  return created;
}

export async function reassignShipmentRecord({ shipmentId, assignedStaffId = null }) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const cleanStaff = assignedStaffId || null;

  const { data: rpcData, error: rpcErr } = await supabase.rpc('reassign_shipment_staff', {
    p_shipment_id: shipmentId,
    p_assigned_delivery_staff_id: cleanStaff,
  });

  if (!rpcErr) return rpcData;
  if (!isMissingRpcError(rpcErr)) throw rpcErr;

  const { data: updated, error: updateErr } = await supabase
    .from('shipments')
    .update({ assigned_delivery_staff_id: cleanStaff })
    .eq('id', shipmentId)
    .select('*')
    .single();
  if (updateErr) throw updateErr;
  return updated;
}

export async function updateShipmentStatusRecord({
  shipmentId,
  newStatus,
  note = '',
  failureReason = '',
  codCollected = null,
}) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const cleanNote = note?.trim() || null;
  const cleanFailure = failureReason?.trim() || null;

  const { data: rpcData, error: rpcErr } = await supabase.rpc('update_shipment_status_safe', {
    p_shipment_id: shipmentId,
    p_new_status: newStatus,
    p_note: cleanNote,
    p_failure_reason: cleanFailure,
    p_cod_collected: codCollected,
  });

  if (!rpcErr) return rpcData;
  if (!isMissingRpcError(rpcErr)) throw rpcErr;

  // Fallback to Phase 3 3-argument RPC signature
  const { data: fallbackData, error: fallbackErr } = await supabase.rpc(
    'update_shipment_status_safe',
    {
      p_shipment_id: shipmentId,
      p_new_status: newStatus,
      p_note: cleanFailure && !cleanNote ? cleanFailure : cleanNote,
    }
  );
  if (fallbackErr) throw fallbackErr;
  return fallbackData;
}
