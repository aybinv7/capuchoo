import { Args, Flags } from "@oclif/core";
import chalk from "chalk";
import { BaseCommand } from "../../base-command.js";
import { withJsonFailure } from "../../cli/json-output.js";
import { confirm, isInteractive, whileWaiting } from "../../cli/prompts.js";
import { requireSession } from "../../cli/session.js";
import { requireProductionName } from "../../delivery/production-name.js";
import { describePromotion, planPromotion, type PromotionScope } from "../../delivery/promotion.js";
import { promotionTarget } from "../../delivery/promotion-target.js";

export default class ChannelPromote extends BaseCommand {
  static override description =
    "Deliver what a channel serves to the next one, dev to staging to prod; nothing is rebuilt";

  static override examples = [
    "<%= config.bin %> channel promote dev",
    "<%= config.bin %> channel promote staging --dry-run",
    "<%= config.bin %> channel promote dev --to prod --only ota",
    '<%= config.bin %> channel promote staging --yes --confirm prod --reason "tested for two days"',
  ];

  static override args = {
    channel: Args.string({ required: true, description: "Channel to promote from, e.g. dev" }),
  };

  static override flags = {
    to: Flags.string({
      description: "Channel to promote to; by default the release channel of the next environment",
    }),
    only: Flags.string({
      options: ["ota", "native"],
      description: "Move only the web bundle or only the native build",
    }),
    reason: Flags.string({ description: "Why, recorded in the channel history" }),
    "dry-run": Flags.boolean({
      default: false,
      description: "Show what would move and whether it is allowed; change nothing",
    }),
    yes: Flags.boolean({ char: "y", default: false, description: "Do not ask for confirmation" }),
    confirm: Flags.string({
      description: "The production channel's name typed out, required with --yes or --json",
    }),
    json: Flags.boolean({ default: false, description: "Machine-readable output" }),
  };

  async run(): Promise<void> {
    const { args, flags } = await this.parse(ChannelPromote);

    await withJsonFailure(
      flags.json,
      (line) => this.log(line),
      async () => {
        const { project, cloud } = requireSession();
        const [channels, app] = await whileWaiting(
          "Reading the channels...",
          Promise.all([cloud.channels(project.cloudAppId), cloud.app(project.cloudAppId)]),
        );
        const from = channels.find((channel) => channel.name === args.channel);
        if (!from)
          throw new Error(
            `Channel "${args.channel}" does not exist for this app. Available: ${channels.map((channel) => channel.name).join(", ") || "none"}.`,
          );
        const to = promotionTarget(from, channels, flags.to);
        const [source, target] = await whileWaiting(
          "Reading what they serve...",
          Promise.all([cloud.channelDetail(from.id), cloud.channelDetail(to.id)]),
        );

        const plan = planPromotion({
          source,
          target,
          only: (flags.only ?? "both") as PromotionScope,
          sharedFrom: app.shared_builds_from ?? null,
        });
        const moving = describePromotion(plan, target);

        const report = (extra: Record<string, unknown>) =>
          this.log(
            JSON.stringify(
              {
                ok: true,
                from: source.name,
                to: target.name,
                bundle: plan.bundle?.id ?? null,
                native: plan.native?.id ?? null,
                ...extra,
              },
              null,
              2,
            ),
          );

        if (moving.length === 0) {
          if (flags.json) return report({ changed: false });
          this.log(
            `\n  ${chalk.bold(target.name)} already serves what ${chalk.bold(source.name)} serves. Nothing to do.\n`,
          );
          return;
        }

        if (!flags.json) {
          this.log("");
          this.log(`  ${chalk.bold(source.name)} -> ${chalk.bold(target.name)}`);
          for (const line of moving) this.log(`  ${line}`);
          if (target.health) this.log(chalk.dim(`  ${target.health.devices} devices follow it`));
          this.log("");
        }

        if (plan.refusal) {
          const hint =
            plan.refusal.reason === "flavour-mismatch"
              ? "\n  To promote builds, turn on “One build for every channel” in the app's settings, or publish one for this channel."
              : "";
          throw new Error(`${plan.refusal.message}${hint}`);
        }

        if (flags["dry-run"]) {
          if (flags.json) return report({ changed: false, dry_run: true });
          this.log(chalk.dim("  Dry run: nothing was changed.\n"));
          return;
        }

        const ask = !flags.yes && !flags.json && isInteractive();
        const problem = await requireProductionName({
          channel: target,
          given: flags.confirm,
          ask,
        });
        if (problem) throw new Error(problem);
        if (ask && target.environment !== "prod") {
          const proceed = await confirm(`Promote to "${target.name}"?`, { default: true });
          if (!proceed) throw new Error("Cancelled. Nothing was changed.");
        }

        const updated = await cloud.pointChannel(target.id, {
          ...(plan.bundle ? { bundle_id: plan.bundle.id } : {}),
          ...(plan.native ? { native_id: plan.native.id } : {}),
          reason: flags.reason ?? `promoted from ${source.name}`,
        });

        if (flags.json) return report({ changed: true, channel: updated });
        this.log(`  ${chalk.green("Promoted")} ${source.name} to ${chalk.bold(target.name)}`);
        if (updated.paused)
          this.log(chalk.yellow("  The channel is paused: nothing is served until it resumes."));
        this.log("");
      },
    );
  }
}
