import path from "node:path";
import { APP_FLAVOURS, type Environment } from "@capuchoo/core";
import { Flags } from "@oclif/core";
import chalk from "chalk";
import { BaseCommand } from "../../base-command.js";
import { whileWaiting } from "../../cli/prompts.js";
import { requireLinkedApp } from "../../cli/team.js";
import { findFlavourIcon, readIconFile } from "../../deploy/app-icon-source.js";
import { describeIcon, planIconSync, serverIcon, uploadIcon } from "../../deploy/app-icon-sync.js";
import { resolveFlavour } from "../../pipeline/flavour.js";

/**
 * Sets the app's icon from a flavour's launcher artwork, or from a file. Unlike a deploy, it
 * replaces whatever the app shows, including an icon an admin uploaded in the dashboard.
 */
export default class AppIcon extends BaseCommand {
  static override description = "Set the app's icon from a flavour's launcher artwork";

  static override examples = [
    "<%= config.bin %> app icon",
    "<%= config.bin %> app icon --flavour dev",
    "<%= config.bin %> app icon --file assets/store-icon.png",
    "<%= config.bin %> app icon --dry-run",
  ];

  static override flags = {
    flavour: Flags.string({
      description: "Whose asset directory to take icon-only.png from",
      options: [...APP_FLAVOURS],
      default: "prod",
      exclusive: ["file"],
    }),
    file: Flags.string({ description: "Upload this PNG, JPEG or WebP instead" }),
    "dry-run": Flags.boolean({ default: false, description: "Check the icon, upload nothing" }),
    json: Flags.boolean({ default: false, description: "Machine-readable output" }),
  };

  async run(): Promise<void> {
    const { flags } = await this.parse(AppIcon);
    const { cloud, project } = requireLinkedApp(this);
    const appDir = process.cwd();
    const environment = flags.flavour as Environment;

    const lookup = flags.file
      ? readIconFile(appDir, path.resolve(appDir, flags.file))
      : (() => {
          const flavour = resolveFlavour(appDir, project, environment);
          return findFlavourIcon({
            appDir,
            assetPath: flavour.assetPath,
            declaredAssetPath: flavour.config.assetPath,
          });
        })();
    if (!lookup.found) return this.error(`No icon to upload: ${lookup.reason}`);

    const profile = await whileWaiting("Reading the app...", cloud.whoami());
    if (!profile) return this.error("The stored credentials were rejected. Sign in again.");
    const plan = planIconSync({
      lookup,
      server: serverIcon(profile.apps.find((app) => app.id === project.cloudAppId)),
      environment,
      explicit: true,
    });

    const icon = lookup.icon;
    const report = (uploaded: boolean, mark: string, message: string) => {
      if (!flags.json) return void process.stderr.write(`${mark} ${message}\n`);
      this.log(
        JSON.stringify(
          { uploaded, dryRun: flags["dry-run"], action: plan.action, message, file: icon.file },
          null,
          2,
        ),
      );
    };

    const summary = `${icon.file} (${describeIcon(icon)})`;
    if (plan.action === "skip")
      return report(false, chalk.dim("-"), `Nothing to do: ${plan.reason}`);
    if (flags["dry-run"]) return report(false, chalk.yellow("!"), `Would upload ${summary}`);

    const result = await whileWaiting(
      "Uploading the icon...",
      uploadIcon(cloud, project.cloudAppId, plan.icon),
    );
    if (!result.ok) return this.error(`The icon was not uploaded: ${result.reason}`);
    report(true, chalk.green("✓"), `${project.appName} now shows ${summary}`);
  }
}
