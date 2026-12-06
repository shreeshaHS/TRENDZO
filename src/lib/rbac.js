export const ADMIN_ROLE_CODES = ['super_admin', 'admin'];

export const STAFF_ROLE_CODES = [
  'operations_manager',
  'inventory_staff',
  'order_staff',
  'support_staff',
  'delivery_staff',
];

export const ORDER_TRANSITIONS = {
  pending: ['confirmed', 'processing', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: [],
};

export const SHIPMENT_STATUSES = [
  'pending',
  'packed',
  'dispatched',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'failed_attempt',
  'returned',
];

export const DELIVERY_PROGRESS_STEPS = [
  'pending',
  'packed',
  'dispatched',
  'in_transit',
  'out_for_delivery',
  'delivered',
];

export const SHIPMENT_TRANSITIONS = {
  pending: ['packed', 'dispatched', 'in_transit', 'out_for_delivery'],
  packed: ['dispatched', 'in_transit', 'out_for_delivery', 'delivered'],
  dispatched: ['in_transit', 'out_for_delivery', 'delivered', 'failed_attempt', 'returned'],
  in_transit: ['out_for_delivery', 'delivered', 'failed_attempt', 'returned'],
  out_for_delivery: ['delivered', 'failed_attempt', 'returned'],
  failed_attempt: ['out_for_delivery', 'delivered', 'returned'],
  delivered: ['returned'],
  returned: [],
};

/**
 * Resolves effective permission codes using strict precedence:
 * 1. Inactive profile or inactive role -> []
 * 2. Non-admin/non-staff role -> []
 * 3. super_admin -> all known permissions
 * 4. Explicit per-user 'deny' overrides explicit 'grant' and role permissions
 * 5. Explicit per-user 'grant' adds to role permissions
 */
export function resolveEffectivePermissions({
  roleCode,
  isProfileActive = true,
  isRoleActive = true,
  allPermissionCodes = [],
  rolePermissionCodes = [],
  userOverrides = [],
}) {
  if (!isProfileActive || !isRoleActive) return [];

  const isAdmin = ADMIN_ROLE_CODES.includes(roleCode);
  const isStaff = STAFF_ROLE_CODES.includes(roleCode);
  if (!isAdmin && !isStaff) return [];

  if (roleCode === 'super_admin') {
    return Array.from(new Set(allPermissionCodes));
  }

  const effective = new Set(rolePermissionCodes);
  const denied = new Set();

  for (const ov of userOverrides || []) {
    if (!ov?.code) continue;
    if (ov.effect === 'deny') {
      denied.add(ov.code);
    } else if (ov.effect === 'grant') {
      effective.add(ov.code);
    }
  }

  for (const d of denied) {
    effective.delete(d);
  }

  return Array.from(effective);
}

export function isValidOrderTransition(fromStatus, toStatus) {
  if (!fromStatus || !toStatus) return false;
  if (fromStatus === toStatus) return true;
  const allowed = ORDER_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function isValidShipmentTransition(fromStatus, toStatus) {
  if (!fromStatus || !toStatus) return false;
  if (fromStatus === toStatus) return true;
  const allowed = SHIPMENT_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function getAllowedNextShipmentStatuses(currentStatus) {
  if (!currentStatus) return SHIPMENT_STATUSES;
  return [currentStatus, ...(SHIPMENT_TRANSITIONS[currentStatus] || [])];
}
