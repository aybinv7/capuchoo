import type { AppRole } from "@capuchoo/core";
import type { OrganizationRole } from "@/shared/database/schema";

/** The server's JSON, as `services/server/src/http/serializers.ts` writes it. */

export interface LoginResponse {
  token: string;
  expires_at: string;
  user: { id: string; email: string; full_name: string };
}

export interface ServerApp {
  id: string;
  name: string;
  app_id: string;
  platform: string;
  organization_id: string;
  icon_url?: string | null;
  prod_role?: AppRole;
  role?: AppRole;
  counts?: { channels: number; devices: number; bundles: number; natives: number };
}

export interface MeResponse {
  user: { id: string; email: string; full_name: string | null; role?: "instance_admin" };
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    role: OrganizationRole | null;
  }>;
  apps: ServerApp[];
}
