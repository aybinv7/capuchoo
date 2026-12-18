import { request, type Credentials } from "./http";
import type { LoginResponse, MeResponse, ServerApp } from "./types";

/** The routes of `services/server/src/routes/auth.ts` and the account's app list. */
export const authApi = {
  login: (endpoint: string, email: string, password: string) =>
    request<LoginResponse>({ endpoint, token: null }, "POST", "/api/auth/login", {
      email,
      password,
    }),

  logout: (credentials: Credentials) => request<unknown>(credentials, "POST", "/api/auth/logout"),

  me: (credentials: Credentials) => request<MeResponse>(credentials, "GET", "/api/auth/me"),

  apps: (credentials: Credentials) =>
    request<ServerApp[]>(credentials, "GET", "/api/apps?counts=1"),
};
