import { describe, expect, it } from 'vitest';
import {
  getAllowedNextShipmentStatuses,
  isValidOrderTransition,
  isValidShipmentTransition,
  resolveEffectivePermissions,
} from '../rbac';

describe('resolveEffectivePermissions', () => {
  const allPerms = [
    'staff_dashboard.read',
    'orders.read',
    'orders.write',
    'inventory.read',
    'inventory.write',
    'support.read',
    'delivery.read',
  ];

  it('denies all permissions when profile or role is inactive', () => {
    expect(
      resolveEffectivePermissions({
        roleCode: 'operations_manager',
        isProfileActive: false,
        isRoleActive: true,
        allPermissionCodes: allPerms,
        rolePermissionCodes: ['orders.read'],
      })
    ).toEqual([]);

    expect(
      resolveEffectivePermissions({
        roleCode: 'super_admin',
        isProfileActive: true,
        isRoleActive: false,
        allPermissionCodes: allPerms,
        rolePermissionCodes: ['orders.read'],
      })
    ).toEqual([]);
  });

  it('denies all permissions for non-admin and non-staff roles such as customer', () => {
    expect(
      resolveEffectivePermissions({
        roleCode: 'customer',
        isProfileActive: true,
        isRoleActive: true,
        allPermissionCodes: allPerms,
        rolePermissionCodes: ['orders.read'],
        userOverrides: [{ code: 'orders.read', effect: 'grant' }],
      })
    ).toEqual([]);
  });

  it('grants every known permission to active super_admin', () => {
    const result = resolveEffectivePermissions({
      roleCode: 'super_admin',
      isProfileActive: true,
      isRoleActive: true,
      allPermissionCodes: allPerms,
      rolePermissionCodes: [],
    });
    expect(result).toEqual(allPerms);
  });

  it('applies user grant overrides on top of role permissions', () => {
    const result = resolveEffectivePermissions({
      roleCode: 'support_staff',
      isProfileActive: true,
      isRoleActive: true,
      allPermissionCodes: allPerms,
      rolePermissionCodes: ['staff_dashboard.read', 'support.read'],
      userOverrides: [{ code: 'orders.read', effect: 'grant' }],
    });
    expect(result).toContain('orders.read');
    expect(result).toContain('support.read');
  });

  it('ensures explicit deny overrides take precedence over both role permissions and grant overrides', () => {
    const result = resolveEffectivePermissions({
      roleCode: 'order_staff',
      isProfileActive: true,
      isRoleActive: true,
      allPermissionCodes: allPerms,
      rolePermissionCodes: ['orders.read', 'orders.write'],
      userOverrides: [
        { code: 'orders.write', effect: 'grant' },
        { code: 'orders.write', effect: 'deny' },
        { code: 'orders.read', effect: 'deny' },
      ],
    });
    expect(result).toEqual([]);
  });
});

describe('isValidOrderTransition', () => {
  it('allows valid forward fulfillment transitions and no-op status saves', () => {
    expect(isValidOrderTransition('pending', 'confirmed')).toBe(true);
    expect(isValidOrderTransition('confirmed', 'processing')).toBe(true);
    expect(isValidOrderTransition('processing', 'shipped')).toBe(true);
    expect(isValidOrderTransition('shipped', 'delivered')).toBe(true);
    expect(isValidOrderTransition('delivered', 'delivered')).toBe(true);
  });

  it('blocks invalid or backward status transitions', () => {
    expect(isValidOrderTransition('pending', 'delivered')).toBe(false);
    expect(isValidOrderTransition('cancelled', 'processing')).toBe(false);
    expect(isValidOrderTransition('returned', 'shipped')).toBe(false);
    expect(isValidOrderTransition('delivered', 'pending')).toBe(false);
    expect(isValidOrderTransition('', 'confirmed')).toBe(false);
  });
});

describe('shipment transition helpers', () => {
  it('allows valid forward shipment progression and retry from failed_attempt', () => {
    expect(isValidShipmentTransition('pending', 'packed')).toBe(true);
    expect(isValidShipmentTransition('dispatched', 'in_transit')).toBe(true);
    expect(isValidShipmentTransition('out_for_delivery', 'delivered')).toBe(true);
    expect(isValidShipmentTransition('out_for_delivery', 'failed_attempt')).toBe(true);
    expect(isValidShipmentTransition('failed_attempt', 'out_for_delivery')).toBe(true);
    expect(isValidShipmentTransition('delivered', 'delivered')).toBe(true);
  });

  it('blocks backward shipment transitions once delivered or returned', () => {
    expect(isValidShipmentTransition('delivered', 'pending')).toBe(false);
    expect(isValidShipmentTransition('delivered', 'out_for_delivery')).toBe(false);
    expect(isValidShipmentTransition('returned', 'delivered')).toBe(false);
  });

  it('returns allowed next shipment statuses starting with current status', () => {
    const nextFromOut = getAllowedNextShipmentStatuses('out_for_delivery');
    expect(nextFromOut[0]).toBe('out_for_delivery');
    expect(nextFromOut).toContain('delivered');
    expect(nextFromOut).toContain('failed_attempt');
  });
});
