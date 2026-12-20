import type { Timestamp } from "./common";

export type Role = "ADMIN" | "MANAGER" | "WORKER";

export interface AssignableUser {
  id: string;
  name: string;
  role: Role;
}

export interface User extends AssignableUser {
  email: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: User;
}

/** Body of POST /users. PATCH /users/:id takes any subset, plus `active`. */
export interface UserInput {
  name: string;
  email: string;
  role: Role;
  password: string;
}
