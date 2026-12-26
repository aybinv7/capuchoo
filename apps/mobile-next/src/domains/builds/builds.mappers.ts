import { parsePipelinePlan, type PipelinePlan } from "@capuchoo/core";
import type {
  ServerBuild,
  ServerBuildChild,
  ServerBuildDetail,
  ServerBuildEvent,
  ServerBuildJob,
} from "@/shared/api/builds.types";
import type { BuildTable } from "@/shared/database/schema";

/** What a build's page shows beyond its row: its CI jobs, own events, deploys and planned jobs. */
export interface BuildDetailDocument {
  jobs: ServerBuildJob[];
  events: ServerBuildEvent[];
  children: ServerBuildChild[];
  plan: PipelinePlan | null;
}

function channelsOf(row: ServerBuild): string[] {
  const names = new Set<string>(row.target_channel_names ?? []);
  if (row.channel_name) names.add(row.channel_name);
  return [...names];
}

export function toBuild(accountId: string, row: ServerBuild, detail: string | null = null) {
  return {
    account_id: accountId,
    id: row.id,
    app_id: row.app_id,
    kind: row.kind,
    status: row.status,
    source: row.source,
    title: row.title,
    trigger: row.trigger,
    workflow: row.workflow,
    version_name: row.version_name,
    version_code: row.version_code,
    flavour: row.flavour,
    commit_sha: row.commit_sha,
    ref: row.ref,
    pipeline_url: row.pipeline_url,
    actor_email: row.actor_email ?? null,
    bundle_id: row.bundle_id,
    native_id: row.native_id,
    error: row.error,
    channels: JSON.stringify(channelsOf(row)),
    child_count: row.child_count ?? 0,
    detail,
    started_at: row.started_at,
    finished_at: row.finished_at,
    created_at: row.created_at,
  } satisfies BuildTable;
}

export function toBuildDetail(accountId: string, row: ServerBuildDetail): BuildTable {
  const document: BuildDetailDocument = {
    jobs: row.jobs ?? [],
    events: row.events ?? [],
    children: row.children ?? [],
    plan: row.plan ?? null,
  };
  return toBuild(
    accountId,
    { ...row, child_count: row.children?.length ?? row.child_count ?? 0 },
    JSON.stringify(document),
  );
}

/** A stored detail, or null when it was never fetched or does not parse. */
export function parseBuildDetail(json: string | null): BuildDetailDocument | null {
  if (!json) return null;
  try {
    const value = JSON.parse(json) as Partial<BuildDetailDocument>;
    return {
      jobs: Array.isArray(value.jobs) ? value.jobs : [],
      events: Array.isArray(value.events) ? value.events : [],
      children: Array.isArray(value.children) ? value.children : [],
      plan: parsePipelinePlan(value.plan),
    };
  } catch {
    return null;
  }
}
