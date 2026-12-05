import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { env, getAuthRedirectUrl } from '../config/env';
import { createEphemeralAuthClient, supabase } from '../lib/supabase';
import { isValidEmail, sanitizeNextPath } from '../lib/validators';
import {
  ADMIN_ROLE_CODES,
  STAFF_ROLE_CODES,
  resolveEffectivePermissions,
} from '../lib/rbac';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [roleCode, setRoleCode] = useState(null);
  const [roleName, setRoleName] = useState(null);
  const [isAccountActive, setIsAccountActive] = useState(true);
  const [permissions, setPermissions] = useState([]);
  const [overrides, setOverrides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const clearAuthState = useCallback(() => {
    setProfile(null);
    setRoleCode(null);
    setRoleName(null);
    setIsAccountActive(true);
    setPermissions([]);
    setOverrides([]);
  }, []);

  const loadAuthorization = useCallback(
    async (user) => {
      if (!user || !supabase) {
        clearAuthState();
        setLoading(false);
        return;
      }

      setLoading(true);
      setAuthError(null);

      try {
        const [{ data: profileData, error: profileErr }, { data: userRoleData, error: roleErr }] =
          await Promise.all([
            supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
            supabase
              .from('user_roles')
              .select('is_active, roles(id, code, name, is_admin_tier)')
              .eq('user_id', user.id)
              .maybeSingle(),
          ]);

        if (profileErr) throw profileErr;
        if (roleErr) throw roleErr;

        const roleRecord = userRoleData?.roles;
        const isActiveProfile = profileData?.is_active !== false;
        const isActiveRole = userRoleData?.is_active !== false;
        const activeFlag = isActiveProfile && isActiveRole;

        const resolvedCode = roleRecord?.code || 'customer';
        const isAdminTier =
          Boolean(roleRecord?.is_admin_tier) || ADMIN_ROLE_CODES.includes(resolvedCode);
        const isStaffTier = STAFF_ROLE_CODES.includes(resolvedCode);

        setProfile(profileData || { id: user.id, email: user.email, full_name: '' });
        setRoleCode(resolvedCode);
        setRoleName(roleRecord?.name || resolvedCode);
        setIsAccountActive(activeFlag);

        if (!activeFlag || (!isAdminTier && !isStaffTier)) {
          setPermissions([]);
          setOverrides([]);
          setLoading(false);
          return;
        }

        const [allPermsRes, rpRes, overridesRes] = await Promise.all([
          resolvedCode === 'super_admin'
            ? supabase.from('permissions').select('code')
            : Promise.resolve({ data: [] }),
          supabase
            .from('role_permissions')
            .select('permissions(code)')
            .eq('role_id', roleRecord.id),
          supabase
            .from('user_permission_overrides')
            .select('effect, reason, permissions(code)')
            .eq('user_id', user.id),
        ]);

        if (rpRes.error) throw rpRes.error;

        const allCodes = (allPermsRes.data || []).map((p) => p.code);
        const roleCodes = (rpRes.data || []).map((r) => r.permissions?.code).filter(Boolean);
        // Gracefully tolerate missing user_permission_overrides if Phase 3 SQL migration hasn't run yet
        const userOverrides = overridesRes.error
          ? []
          : (overridesRes.data || [])
              .map((o) => ({
                code: o.permissions?.code,
                effect: o.effect,
                reason: o.reason,
              }))
              .filter((o) => Boolean(o.code));

        setOverrides(userOverrides);
        setPermissions(
          resolveEffectivePermissions({
            roleCode: resolvedCode,
            isProfileActive: isActiveProfile,
            isRoleActive: isActiveRole,
            allPermissionCodes: allCodes,
            rolePermissionCodes: roleCodes,
            userOverrides,
          })
        );
      } catch (err) {
        setAuthError(err.message || 'Failed to verify account authorization.');
        clearAuthState();
      } finally {
        setLoading(false);
      }
    },
    [clearAuthState]
  );

  useEffect(() => {
    if (!env.isConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!mounted) return;
      setSession(initialSession);
      loadAuthorization(initialSession?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      loadAuthorization(nextSession?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadAuthorization]);

  const signIn = useCallback(async (email, password) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }, []);

  const signUp = useCallback(async ({ email, password, fullName, redirectPath = '/auth/callback' }) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName?.trim() || '',
        },
        emailRedirectTo: getAuthRedirectUrl(redirectPath),
      },
    });
    if (error) throw error;
    return data;
  }, []);

  const resendVerificationEmail = useCallback(async (email, redirectPath = '/auth/callback') => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const trimmedEmail = String(email || '').trim();
    if (!isValidEmail(trimmedEmail)) throw new Error('Enter a valid email address.');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: trimmedEmail,
      options: {
        emailRedirectTo: getAuthRedirectUrl(redirectPath),
      },
    });
    if (error) throw error;
  }, []);

  const requestPasswordReset = useCallback(async (email, nextPath = '/login') => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const trimmedEmail = String(email || '').trim();
    if (!isValidEmail(trimmedEmail)) throw new Error('Enter a valid email address.');
    const safeNext = sanitizeNextPath(nextPath, '/login');
    const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
      redirectTo: getAuthRedirectUrl(
        `/auth/callback?type=recovery&next=${encodeURIComponent(safeNext)}`
      ),
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (newPassword) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    if (!newPassword || newPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
      data: {
        must_change_password: false,
        password_changed_at: new Date().toISOString(),
      },
    });
    if (error) throw error;
    return data;
  }, []);

  const completeTemporaryPasswordChange = useCallback(
    async ({ temporaryPassword, newPassword }) => {
      if (!supabase || !session?.user?.email) throw new Error('Sign in required.');
      if (!temporaryPassword) throw new Error('Enter your temporary password.');
      if (!newPassword || newPassword.length < 8) {
        throw new Error('New password must be at least 8 characters long.');
      }
      if (newPassword === temporaryPassword) {
        throw new Error('New password must be different from your temporary password.');
      }

      const verifier = createEphemeralAuthClient();
      if (!verifier) throw new Error('Supabase is not configured.');

      const { error: verifyErr } = await verifier.auth.signInWithPassword({
        email: session.user.email,
        password: temporaryPassword,
      });
      if (verifyErr) {
        throw new Error(
          'Temporary password is incorrect. Please check the temporary password sent by your administrator.'
        );
      }

      const { data, error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
        data: {
          must_change_password: false,
          password_changed_at: new Date().toISOString(),
        },
      });
      if (updateErr) throw updateErr;

      const { data: sessionRes } = await supabase.auth.getSession();
      if (sessionRes?.session) {
        setSession(sessionRes.session);
      } else if (data?.user) {
        setSession((prev) => (prev ? { ...prev, user: data.user } : prev));
      }
      return data;
    },
    [session?.user?.email]
  );

  const updateCustomerProfile = useCallback(
    async ({ full_name, phone, preferred_language, preferred_theme }) => {
      if (!supabase || !session?.user?.id) throw new Error('Sign in required.');
      const payload = {
        full_name: full_name?.trim() || '',
        phone: phone?.trim() || null,
        ...(preferred_language ? { preferred_language } : {}),
        ...(preferred_theme ? { preferred_theme } : {}),
      };
      const { data, error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', session.user.id)
        .select('*')
        .single();
      if (error) throw error;
      setProfile(data);
      return data;
    },
    [session?.user?.id]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    clearAuthState();
  }, [clearAuthState]);

  const isSuperAdmin = isAccountActive && roleCode === 'super_admin';
  const isAuthorizedAdmin = isAccountActive && ADMIN_ROLE_CODES.includes(roleCode);
  const isStaffTier = STAFF_ROLE_CODES.includes(roleCode);
  const isAuthorizedStaff = isAccountActive && (isAuthorizedAdmin || isStaffTier);

  const hasPermission = useCallback(
    (code) => {
      if (!isAuthorizedStaff) return false;
      if (isSuperAdmin) return true;
      if (!code) return true;
      return permissions.includes(code);
    },
    [isAuthorizedStaff, isSuperAdmin, permissions]
  );

  const refreshAuth = useCallback(
    () => loadAuthorization(session?.user ?? null),
    [loadAuthorization, session?.user]
  );

  const mustChangePassword = Boolean(session?.user?.user_metadata?.must_change_password);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      roleCode,
      roleName,
      permissions,
      overrides,
      loading,
      authError,
      isAccountActive,
      isAuthorizedAdmin,
      isAuthorizedStaff,
      isStaffTier,
      isSuperAdmin,
      mustChangePassword,
      isCustomerActive: Boolean(session?.user && profile?.is_active !== false),
      hasPermission,
      signIn,
      signUp,
      resendVerificationEmail,
      requestPasswordReset,
      updatePassword,
      completeTemporaryPasswordChange,
      updateCustomerProfile,
      signOut,
      refreshAuth,
    }),
    [
      session,
      profile,
      roleCode,
      roleName,
      permissions,
      overrides,
      loading,
      authError,
      isAccountActive,
      isAuthorizedAdmin,
      isAuthorizedStaff,
      isStaffTier,
      isSuperAdmin,
      mustChangePassword,
      hasPermission,
      signIn,
      signUp,
      resendVerificationEmail,
      requestPasswordReset,
      updatePassword,
      completeTemporaryPasswordChange,
      updateCustomerProfile,
      signOut,
      refreshAuth,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
