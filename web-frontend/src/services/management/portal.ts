import type { AuthenticatedUser } from "@/services/auth/types";

export type ManagementPortal = "owner" | "admin" | "staff";

export function managementPortalForRoles(roles: readonly string[]): ManagementPortal | null {
  if (roles.includes("driver")) return null;
  return roles.includes("owner") ? "owner" : roles.includes("admin") ? "admin" : roles.includes("staff") ? "staff" : null;
}

// Management requests run in the browser after the shared session lookup.
// The authenticated account determines the prefix, never the current URL.
let authenticatedPortal: ManagementPortal | null = null;

export function setManagementApiUser(user: AuthenticatedUser | null) {
  const roles = (user?.roles ?? []).map((role) => typeof role === "string" ? role : role.name ?? "");
  authenticatedPortal = managementPortalForRoles(roles);
}

export function managementApiPath(path: string) {
  if (!authenticatedPortal) throw new Error("A management session is required.");
  return `/api/management/${authenticatedPortal}/${path.replace(/^\/+/, "")}`;
}
