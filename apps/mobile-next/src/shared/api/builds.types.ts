import type { JobStatus, PipelinePlan, PipelineStep } from "@capuchoo/core";
import type { BuildKind, BuildStatus, Environment } from "@/shared/database/schema";

/** One row of `GET /api/apps/:id/builds`. */
export interface ServerBuild {
  id: string;
  app_id: string;
  kind: BuildKind;
  status: BuildStatus;
  source: string;
  title: string | null;
  trigger: string | null;
  workflow: string | null;
  version_name: string | null;
  version_code: number | null;
  flavour: Environment | null;
  commit_sha: string | null;
  ref: string | null;
  pipeline_url: string | null;
  actor_email?: string | null;
  bundle_id: string | null;
  native_id: string | null;
  error: string | null;
  channel_name: string | null;
  child_count?: number | null;
  target_channel_names?: string[];
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface ServerBuildEvent {
  id: string;
  step: string;
  status: "running" | "succeeded" | "failed" | "skipped" | "info";
  message: string | null;
  created_at: string;
}

export interface ServerBuildJob {
  id: string;
  name: string;
  plan_key: string | null;
  stage: string | null;
  status: JobStatus;
  attempt: number;
  url: string | null;
  steps: PipelineStep[];
  started_at: string | null;
  finished_at: string | null;
  updated_at: string;
}

export interface ServerBuildChild extends ServerBuild {
  run_attempt?: number | null;
  events: ServerBuildEvent[];
}

/** `GET /api/builds/:id`. */
export interface ServerBuildDetail extends ServerBuild {
  events: ServerBuildEvent[];
  jobs: ServerBuildJob[];
  children: ServerBuildChild[];
  plan?: PipelinePlan | null;
}
