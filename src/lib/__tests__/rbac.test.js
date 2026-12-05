import { describe, expect, it } from 'vitest';
import { isValidOrderTransition, resolveEffectivePermissions } from '../rbac';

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
