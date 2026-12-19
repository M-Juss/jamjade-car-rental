import { managementPortalForRoles, setManagementApiUser } from "@/services/management/portal";
import { apiGet, apiPost } from "@/services/http";
import { managementModulesForPortal, managementPath } from "@/modules/management/shell/config/module-registry";
import type { AuthenticatedUser, AuthResponse, BackendRole, LoginPayload, UserRole } from "./types";

function normalizeRole(role: BackendRole): string | null {
  if (typeof role === "string") return role;
  return role.name ?? null;
}

export function getUserRoleNames(user: AuthenticatedUser): UserRole[] {
  return (user.roles ?? [])
    .map(normalizeRole)
    .filter((role): role is UserRole => role === "owner" || role === "admin" || role === "staff" || role === "customer" || role === "driver");
}

export function getDashboardPathForUser(user: AuthenticatedUser) {
  const roles = getUserRoleNames(user);

  const portal = managementPortalForRoles(roles);
  if (!portal) return "/login";

  const modules = managementModulesForPortal(portal, new Set(user.permissions ?? []), roles);
  const preferred = portal === "admin" ? "fleetTracker" : "dashboard";
  const landing = modules.find((module) => module.id === preferred) ?? modules[0];
  return landing ? managementPath(portal, landing.id) ?? "/login" : "/login";
}

export async function login(payload: LoginPayload) {
  setManagementApiUser(null);
  const response = await apiPost<AuthResponse>("/api/management/auth/login", payload);

  setManagementApiUser(response.data.user);
  return response.data;
}

export async function getAuthenticatedUser() {
  try {
    const response = await apiGet<AuthResponse>("/api/management/auth/me");
    setManagementApiUser(response.data.user);
    return response.data;
  } catch (error) {
    setManagementApiUser(null);
    throw error;
  }
}

export async function logout() {
  try {
    await apiPost<null>("/api/management/auth/logout");
  } finally {
    setManagementApiUser(null);
  }
}
