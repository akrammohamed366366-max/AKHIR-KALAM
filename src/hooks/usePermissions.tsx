import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ADMIN_EMAIL } from '../config';
import { db } from '../firebase/config';
import { getStaffMember, subscribeStaffMember } from '../firebase/db';
import { FirestoreStaffDoc, PermissionKey } from '../types';
import { useAuth } from './useAuth';

export interface PermissionsContextValue {
  isStaff: boolean;
  isAdmin: boolean;
  isHardAdmin: boolean;
  can: (key: PermissionKey) => boolean;
  staffDoc: FirestoreStaffDoc | null;
  loading: boolean;
  firstAllowedAdminRoute: string | null;
}

export function isVerifiedAdminEmail(params: {
  email: string | null | undefined;
  emailVerified?: boolean;
  providerIds?: string[];
}): boolean {
  if (!params.email) return false;
  const isGoogle = params.providerIds?.includes('google.com') ?? false;
  const isVerified = Boolean(params.emailVerified || isGoogle);
  return isVerified && params.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function getFirstAllowedRoute(params: {
  isAdmin: boolean;
  isStaff: boolean;
  staffDoc: FirestoreStaffDoc | null;
}): string | null {
  const { isAdmin, isStaff, staffDoc } = params;
  if (!isAdmin && !isStaff) return null;

  const check = (key: PermissionKey) =>
    isAdmin ? true : isStaff ? Boolean(staffDoc?.permissions?.[key]) : false;

  if (check('reports_view')) return '/admin';
  if (check('orders_view')) return '/admin/orders';
  if (check('orders_manage')) return '/admin/new-order';
  if (check('catalog_manage')) return '/admin/catalog';
  if (isAdmin) return '/admin/staff';
  if (check('settings_manage')) return '/admin/settings';
  return null;
}

export async function resolvePostLoginRoute(params: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  redirectTo?: string | null;
}): Promise<string> {
  if (params.redirectTo && params.redirectTo.startsWith('/')) {
    return params.redirectTo;
  }

  const isHardAdmin = isVerifiedAdminEmail({
    email: params.email,
    emailVerified: params.emailVerified,
  });

  if (isHardAdmin) {
    return '/admin';
  }

  if (db) {
    try {
      const staffDoc = await getStaffMember(params.uid);
      const isStaff = Boolean(staffDoc && staffDoc.active === true);
      const isAdmin = isStaff && staffDoc?.role === 'admin';
      const firstRoute = getFirstAllowedRoute({ isAdmin, isStaff, staffDoc });
      if (firstRoute) return firstRoute;
    } catch {
      // غير موظف
    }
  }

  return '/';
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export const PermissionsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { firebaseUser, emailVerified, loading: authLoading } = useAuth();
  const [staffDoc, setStaffDoc] = useState<FirestoreStaffDoc | null>(null);
  const [staffLoading, setStaffLoading] = useState(true);

  useEffect(() => {
    if (authLoading) {
      setStaffLoading(true);
      return;
    }

    if (!firebaseUser || !db) {
      setStaffDoc(null);
      setStaffLoading(false);
      return;
    }

    setStaffLoading(true);
    const unsub = subscribeStaffMember(
      firebaseUser.uid,
      (docData) => {
        setStaffDoc(docData);
        setStaffLoading(false);
      },
      () => {
        setStaffDoc(null);
        setStaffLoading(false);
      }
    );

    return () => unsub();
  }, [firebaseUser, authLoading]);

  const value = useMemo<PermissionsContextValue>(() => {
    const isHardAdmin = isVerifiedAdminEmail({
      email: firebaseUser?.email,
      emailVerified: emailVerified || firebaseUser?.emailVerified,
      providerIds: firebaseUser?.providerData?.map((p) => p.providerId),
    });
    const isStaff = Boolean(staffDoc && staffDoc.active === true);
    const isAdmin = isHardAdmin || (isStaff && staffDoc?.role === 'admin');

    const can = (key: PermissionKey): boolean => {
      if (isAdmin) return true;
      if (!isStaff) return false;
      return Boolean(staffDoc?.permissions?.[key]);
    };

    const firstAllowedAdminRoute = getFirstAllowedRoute({
      isAdmin,
      isStaff,
      staffDoc,
    });

    return {
      isStaff,
      isAdmin,
      isHardAdmin,
      can,
      staffDoc,
      loading: authLoading || staffLoading,
      firstAllowedAdminRoute,
    };
  }, [firebaseUser, emailVerified, staffDoc, authLoading, staffLoading]);

  return (
    <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>
  );
};

export function usePermissions(): PermissionsContextValue {
  const ctx = useContext(PermissionsContext);
  if (!ctx) throw new Error('usePermissions must be used inside PermissionsProvider');
  return ctx;
}
