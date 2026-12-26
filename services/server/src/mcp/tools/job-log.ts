import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { badRequest } from "../../lib/errors";
import { buildDetail } from "../../services/build-detail";
import { jobLogs } from "../../services/job-logs";
import { READ_CI } from "../annotations";
import { uuidArg } from "../args";
import { guarded, type ToolContext } from "../context";

const MAX_LINES = 400;

interface LogArgs {
  build: string;
  job: string;
  step?: number;
  find?: string;
  lines: number;
}

async function readLog(ctx: ToolContext, args: LogArgs) {
  const { jobs } = await buildDetail(ctx.deps, ctx.principal, args.build);
  const named = jobs.filter((job) => job.id === args.job || job.name === args.job);
  if (named.length === 0)
    throw badRequest(
      `This run has no job "${args.job}"; it has ${jobs.map((job) => job.name).join(", ")}.`,
      "unknown_job",
    );
  if (named.length > 1)
    throw badRequest(
      `Several jobs are called "${args.job}"; give the job's id from build_details.`,
    );
  const job = named[0]!;
  const summary = { id: job.id, name: job.name, status: job.status };

  const logs = await jobLogs(ctx.deps, ctx.principal, args.build, job.id);
  if (!logs.available) return { job: summary, available: false, reason: logs.reason };

  const steps = logs.steps.map(({ number, name, lines }, index) => ({
    step: index + 1,
    number,
    name,
    lines: lines.length,
  }));
  const chosen = args.step === undefined ? logs.steps : logs.steps.slice(args.step - 1, args.step);
  if (args.step !== undefined && chosen.length === 0)
    throw badRequest(`This job has ${steps.length} steps, no step ${args.step}.`, "unknown_step");
  const wanted = args.find?.toLowerCase();
  const text = chosen
    .flatMap((step) => step.lines)
    .filter((line) => line.kind !== "debug")
    .map((line) => line.text)
    .filter((line) => wanted === undefined || line.toLowerCase().includes(wanted));
  return {
    job: summary,
    available: true,
    steps,
    log: text.slice(-args.lines),
    truncated: text.length > args.lines || logs.truncated,
  };
}

export function registerJobLogTools(server: McpServer, ctx: ToolContext) {
  server.registerTool(
    "job_log",
    {
      title: "Read a job's log",
      description:
        "The log of any finished job of a pipeline run, not only a failed one: its steps, and the end of the whole log, of one step, or of the lines that contain `find`.",
      inputSchema: {
        build: uuidArg("run"),
        job: z.string().min(1).max(200).describe("The job's name or id, from build_details."),
        step: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Only this step, counted from 1 as `steps` lists them."),
        find: z.string().min(1).max(200).optional().describe("Only lines containing this."),
        lines: z
          .number()
          .int()
          .min(1)
          .max(MAX_LINES)
          .default(80)
          .describe("How many, from the end."),
      },
      annotations: READ_CI,
    },
    guarded(ctx, "job_log", (args: LogArgs) => readLog(ctx, args)),
  );
}
