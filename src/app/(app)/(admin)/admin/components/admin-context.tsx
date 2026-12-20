"use client";

/**
 * Staff permissions for the admin UI (from GET /admin/me/permissions) and a
 * page-level gate. Hiding is a convenience: the API returns 403 regardless.
 */
import { createContext, type ReactNode, useContext } from "react";
import { can } from "@/app/(app)/(admin)/admin/utils/permissions";
import { ShieldX } from "@/components/ui/icons";
import type { Permission, StaffPermissions } from "@/lib/api/types";

const AdminContext = createContext<StaffPermissions | null>(null);

export function AdminPermissionsProvider({
  value,
  children,
}: {
  value: StaffPermissions;
  children: ReactNode;
}) {
  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

export function useAdminPermissions() {
  const value = useContext(AdminContext);
  return {
    role: value?.role,
    roleName: value?.roleName ?? null,
    sections: value?.sections ?? [],
    permissions: value?.permissions ?? [],
    can: (...required: Permission[]) => can(value?.permissions, ...required),
  };
}

export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const { can: allowedTo } = useAdminPermissions();
  if (allowedTo(permission)) return <>{children}</>;
  return (
    <div
      role="alert"
      className="mx-auto mt-10 max-w-md space-y-2 rounded-lg border border-border bg-card p-6 text-center"
    >
      <ShieldX className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden />
      <p className="font-medium">You do not have access to this section</p>
      <p className="text-sm text-muted-foreground">
        Your role does not include it. Ask a Super Admin if you need it.
      </p>
    </div>
  );
}
