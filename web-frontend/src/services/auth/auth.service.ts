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
    .filter((role): role is UserRole => role === "owner" || role === "admin" || role === "staff" || role === "customer");
}

export function getDashboardPathForUser(user: AuthenticatedUser) {
  const roles = getUserRoleNames(user);

  if (roles.includes("owner")) return "/admin";

  const permissions = new Set(user.permissions ?? []);
  if (roles.includes("admin")) {
    const modules = managementModulesForPortal("admin", permissions, roles);
    const landing = modules.find((module) => module.id === "fleetTracker") ?? modules[0];
    return landing ? managementPath("admin", landing.id) ?? "/login" : "/login";
  }

  if (!roles.includes("staff")) return "/login";

  const firstAllowedModule = managementModulesForPortal("staff", permissions, roles)[0];

  if (firstAllowedModule) return managementPath("staff", firstAllowedModule.id) ?? "/staff";
  if (roles.includes("staff")) return "/staff";

  return "/login";
}

export async function login(payload: LoginPayload) {
  const response = await apiPost<AuthResponse>("/admin/login", payload);

  return response.data;
}

export async function getAuthenticatedUser() {
  const response = await apiGet<AuthResponse>("/admin/me");

  return response.data;
}

export async function logout() {
  await apiPost<null>("/admin/logout");
}
