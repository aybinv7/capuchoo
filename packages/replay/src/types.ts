import type { RecordedStep } from "@capuchoo/core";
import type { DecodedChange } from "./changeset";

export interface RecordingSegment {
  seq: number;
  size_bytes: number;
  raw_bytes: number;
  events: number;
  errors: number;
  full_snapshot: boolean;
  started_at: string;
  ended_at: string;
}

export interface RecordingAsset {
  id: string;
  path: string;
  content_type: string;
  sha256: string;
  size_bytes: number;
}

export interface LaneEntry {
  id: string;
  /** Wall-clock milliseconds. */
  t: number;
}

export interface ConsoleLaneEntry extends LaneEntry {
  level: "log" | "info" | "warn" | "error" | "debug";
  text: string;
  stack: string | null;
  /** Where an error that carried no stack was logged. */
  site: string | null;
  source: string;
}

export interface NetworkLaneEntry extends LaneEntry {
  transport: string;
  method: string;
  url: string;
  status: number | null;
  duration: number;
  error: string | null;
  traceId: string | null;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  requestBody: string | null;
  responseBody: string | null;
  responseSize: number | null;
}

export interface DatabaseColumn {
  name: string;
  type: string;
  pk: number;
}

export interface DatabaseSnapshot {
  columns: string[];
  rows: unknown[][];
  /** When the snapshot was read; the table's state at that moment. */
  at: number;
  truncated: boolean;
}

export interface DatabaseLaneEntry extends LaneEntry {
  db: string;
  kind: "changeset" | "rows" | "change";
  changes: DecodedChange[];
  table: string | null;
  type: string | null;
  rows: number | null;
  error: string | null;
}

export interface TelemetryLaneEntry extends LaneEntry {
  kind: string;
  name: string;
  duration: number | null;
  data: Record<string, unknown> | null;
  message: string | null;
}

export interface PerfLaneEntry extends LaneEntry {
  kind: string;
  value: number | null;
  duration: number | null;
  name: string | null;
}

/** One thing the user did, with every way a test could find its element again. */
export interface StepLaneEntry extends LaneEntry {
  step: RecordedStep;
  label: string;
}

export interface MarkerLaneEntry extends LaneEntry {
  kind: string;
  label: string;
  data: Record<string, unknown>;
}

export interface Lanes {
  replay: Array<{ type: number; timestamp: number; data: unknown }>;
  console: ConsoleLaneEntry[];
  network: NetworkLaneEntry[];
  database: DatabaseLaneEntry[];
  telemetry: TelemetryLaneEntry[];
  perf: PerfLaneEntry[];
  markers: MarkerLaneEntry[];
  steps: StepLaneEntry[];
  /** Table name to columns, per database, from the schema each source announced. */
  schemas: Record<string, Record<string, DatabaseColumn[]>>;
  /** Starting state per database and table, assembled from snapshot chunks. */
  snapshots: Record<string, Record<string, DatabaseSnapshot>>;
}

export type LaneName = "console" | "network" | "database" | "telemetry" | "perf" | "markers";
