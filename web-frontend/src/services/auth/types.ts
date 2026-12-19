export type UserRole = "owner" | "admin" | "staff" | "customer" | "driver";

export type BackendRole = UserRole | { name?: UserRole | string };

export type AuthenticatedUser = {
  id: number;
  name: string;
  photoUrl?: string | null;
  email: string;
  roles?: BackendRole[];
  permissions?: string[];
};

export type LoginPayload = {
  email: string;
  password: string;
  remember?: boolean;
};

export type AuthResponse = {
  user: AuthenticatedUser;
};
