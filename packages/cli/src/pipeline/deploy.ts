import chalk from "chalk";
import {
  describeFlavourMismatch,
  isFlavour,
  isFlavourAllowed,
  type Environment,
  type ResolvedProjectConfig,
} from "@capuchoo/core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CommandError, type RunOptions } from "../utils/exec.js";
import { Reporter, type Step } from "../utils/reporter.js";
import {
  assembleAndroid,
  collectAndroidArtifact,
  readProductFlavors,
  type BuildType,
} from "./android.js";
import { chooseFlavor, describeAmbiguousFlavor } from "./gradle-variant.js";
import { buildWeb, generateAssets, syncCapacitor, type StepContext } from "./build.js";
import { androidWebAssets, findSourceMaps, stripSourceMaps } from "./source-maps.js";
import {
  buildEnvironment,
  describeFlavourProblems,
  resolveFlavour,
  resolveVersionState,
  writeVersionCodes,
  type ResolvedFlavour,
  type VersionState,
} from "./flavour.js";
import { applyNativeConfig, builtinConfigLimitations } from "./native-config.js";
import { runGradleDeploy, type GradleVersion } from "./gradle-deploy.js";
import { assessEnvIsolation, readLocalEnvSources, type EnvIsolation } from "./env-isolation.js";
import { detectToolchain } from "./toolchain.js";
import { bundleFileName, createBundleZip } from "./zip.js";

/**
 * The deploy pipeline.
 *
 * One code path for OTA and native deploys, and one place where the step list
 * is decided. The steps that will run are computed *before* anything executes,
 * which is what makes the progress numbers true and lets the whole thing be
 * validated with `--dry-run` without touching the project.
 */

export type DeployKind = "ota" | "native";
export type Platform = "android" | "ios";

export interface DeployRequest {
  appDir: string;
  project: ResolvedProjectConfig;
  kind: DeployKind;
  platform: Platform;
  channel: string;
  environment: Environment;
  /** Semantic version being published, already bumped if requested. */
  version: string;
  buildType: BuildType;
  skipAssets: boolean;
  skipBuild: boolean;
  allowUnsigned: boolean;
  /** Gradle product flavour to build, when the project declares more than one. */
  flavor?: string | undefined;
  dryRun: boolean;
  verbose: boolean;
  quiet: boolean;
  /**
   * The app's registered bundle identifiers, when they could be fetched.
   *
   * Undefined means not asked, which must not read as "none registered" - the
   * check below would then warn on every deploy against an older backend.
   */
  identifiers?: RegisteredIdentifier[] | undefined;
  /** `--allow-local-env`: accept `VITE_*` keys the flavour omits being filled from local env files. */
  allowLocalEnv?: boolean | undefined;
  /** Gradle-only apps: the version a deploy chose, passed as Gradle properties. */
  gradleVersion?: GradleVersion | undefined;
  /** Native: the lowest build number the server has not taken for this flavour. */
  minVersionCode?: number | undefined;
  /** Whether the artefact is checked and signed after the build, as the `sign` step. */
  seal?: boolean | undefined;
}

export interface RegisteredIdentifier {
  bundle_id: string;
  flavour?: string | null;
}

export interface DeployArtifact {
  kind: DeployKind;
  filePath: string;
  byteSize: number;
  /** Native only. */
  signed?: boolean;
  /** OTA only. */
  fileCount?: number;
  /** Source maps the build produced, uploaded after the artefact and never shipped. */
  sourceMaps?: Array<{ path: string; file: string }>;
}

export interface DeployOutcome {
  version: string;
  versionCode: number;
  environment: Environment;
  artifact: DeployArtifact | null;
  nativeConfigMethod: string;
  warnings: string[];
  /** Steps that were planned but skipped, with reasons. */
  skipped: Array<{ step: string; reason: string }>;
}

export const DEPLOY_LOG_FILE = "capuchoo-deploy.log";

/** Launcher icons ship inside the binary, so an OTA deploy has no use for new ones. */
const drawsLauncherAssets = (request: DeployRequest) =>
  request.kind === "native" && !request.skipAssets;

/** Where a bundle is packaged: outside the project when it is only a rehearsal. */
const bundleDir = (request: DeployRequest) =>
  request.dryRun ? fs.mkdtempSync(path.join(os.tmpdir(), "capuchoo-")) : request.appDir;

/**
 * Builds the step list for a request.
 *
 * Conditional work is resolved here rather than inside the run loop, so a
 * skipped step never leaves a gap in the numbering.
 */
export function planSteps(request: DeployRequest): Step[] {
  const steps: Step[] = [{ id: "resolve", label: "Resolving flavour and version" }];
  const gradleOnly = request.project.runtime === "android";

  if (!request.skipBuild && !gradleOnly) {
    if (drawsLauncherAssets(request)) {
      steps.push({ id: "assets", label: "Generating launcher assets" });
    }
    steps.push({ id: "web", label: "Building web assets" });
    steps.push({ id: "native-config", label: "Applying native configuration" });
    steps.push({ id: "sync", label: "Syncing Capacitor" });
  }

  steps.push(
    request.kind === "ota"
      ? { id: "bundle", label: "Packaging OTA bundle" }
      : { id: "compile", label: `Compiling ${request.platform} (${request.buildType})` },
  );

  if (request.seal) {
    steps.push({ id: "sign", label: "Checking and signing the artefact" });
  }

  if (!request.dryRun) {
    steps.push({ id: "upload", label: "Uploading to Capuchoo" });
  }

  return steps;
}

/** The command that registers an identifier, as the CLI spells it. */
export function registerIdentifierHint(bundleId: string, flavour: string | null): string {
  return `capuchoo app identifiers add ${bundleId}${flavour ? ` --flavour ${flavour}` : ""}`;
}

/**
 * Checks the request against the project before any work happens.
 *
 * Cheap validation up front matters more than it sounds: the old pipeline
 * bumped the version in `package.json` as step 1, then discovered a missing env
 * file at step 2, leaving the repository holding a version that was never
 * published.
 */
export function validateRequest(request: DeployRequest, flavour: ResolvedFlavour): string[] {
  if (request.project.runtime === "android") return describeGradleOnlyProblems(request);

  const problems = describeFlavourProblems(flavour);

  problems.push(...envIsolation(request, flavour).problems);

  const declaredAppId = flavour.fileEnv.VITE_APP_ID;

  // Checked against what the server has registered, not against the spelling of
  // the identifier. The previous version read `.dev` / `.staging` off the end of
  // VITE_APP_ID and refused on that, which meant an app building every flavour
  // from one identifier - the default setup - could never deploy to its dev
  // channel, and an identifier that merely ended in `.dev` was assumed to be one
  // whether or not anybody said so.
  if (declaredAppId && request.identifiers) {
    const registered = request.identifiers.find((row) => row.bundle_id === declaredAppId);

    if (!registered) {
      problems.push(
        `${flavour.config.envFile} builds ${declaredAppId}, which is not registered ` +
          `for this app. Register it with: ` +
          registerIdentifierHint(
            declaredAppId,
            isFlavour(request.environment) ? request.environment : null,
          ),
      );
    } else if (
      !isFlavourAllowed(
        isFlavour(registered.flavour) ? registered.flavour : null,
        request.environment,
      )
    ) {
      problems.push(
        describeFlavourMismatch(
          declaredAppId,
          registered.flavour as Environment,
          request.environment,
          request.channel,
        ) + ` (from ${flavour.config.envFile})`,
      );
    }
  }

  if (request.kind === "native" && request.platform === "ios") {
    problems.push(
      "iOS native builds are not driven by this CLI yet - archive and upload " +
        "through Xcode, then register the build in the dashboard.",
    );
  }

  const webDir = path.resolve(request.appDir, request.project.webDir);
  if (request.skipBuild && !fs.existsSync(webDir)) {
    problems.push(
      `--skip-build was passed but ${request.project.webDir} does not exist, ` +
        "so there is nothing to publish.",
    );
  }

  return problems;
}

/** A Gradle-only app has no web bundle and no env files; its identity is checked on the built APK. */
function describeGradleOnlyProblems(request: DeployRequest): string[] {
  if (request.kind === "ota")
    return [
      "This is a native Android app, which has no web bundle to publish over the air. " +
        "Publish an APK with deploy native.",
    ];
  if (request.platform === "ios")
    return ["iOS native builds are not driven by this CLI yet; publish through Xcode."];
  if (request.skipBuild)
    return ["--skip-build has nothing to publish in a native app; pass --apk with the built file."];
  return [];
}

/** What the request should hear before the build, without being refused. */
export function requestWarnings(request: DeployRequest, flavour: ResolvedFlavour): string[] {
  return envIsolation(request, flavour).warnings;
}

function envIsolation(request: DeployRequest, flavour: ResolvedFlavour): EnvIsolation {
  if (!flavour.envFile) return { problems: [], warnings: [] };
  return assessEnvIsolation({
    envFileLabel: flavour.config.envFile,
    required: request.project.requiredEnv,
    flavourEnv: flavour.fileEnv,
    sources: readLocalEnvSources(envRoots(request), flavour),
    allowLocalEnv: request.allowLocalEnv ?? false,
    strict: request.environment === "prod",
  });
}

/** Directories Vite may load dotenv files from: the app, and the build directory when it differs. */
function envRoots(request: DeployRequest): string[] {
  const appDir = path.resolve(request.appDir);
  const buildDir = request.project.build.cwd
    ? path.resolve(appDir, request.project.build.cwd)
    : appDir;
  return buildDir === appDir ? [appDir] : [appDir, buildDir];
}

export async function runDeploy(
  request: DeployRequest,
  reporter: Reporter,
): Promise<DeployOutcome> {
  const warnings: string[] = [];
  const skipped: Array<{ step: string; reason: string }> = [];

  const toolchain = detectToolchain(request.appDir);
  const flavour = resolveFlavour(request.appDir, request.project, request.environment);

  const problems = validateRequest(request, flavour);
  if (problems.length > 0) {
    throw new Error(`This deploy cannot proceed:\n  - ${problems.join("\n  - ")}`);
  }

  reporter.plan(planSteps(request));

  if (request.project.runtime === "android") {
    return runGradleDeploy(request, reporter, {
      logFile: path.join(request.appDir, DEPLOY_LOG_FILE),
      verbose: request.verbose,
    });
  }

  // Only a native build changes the installed binary, so only a native build
  // needs a new versionCode.
  const state: VersionState = resolveVersionState(
    request.appDir,
    request.project,
    request.environment,
    request.version,
    request.kind === "native",
    request.minVersionCode,
  );

  const env = buildEnvironment(flavour, state);
  const runOptions: Omit<RunOptions, "cwd" | "env"> = {
    logFile: path.join(request.appDir, DEPLOY_LOG_FILE),
    verbose: request.verbose,
  };
  const context: StepContext = { toolchain, flavour, env, runOptions };

  reporter.begin("resolve");
  reporter.note(
    `${request.environment} flavour, v${state.version} (build ${state.versionCode}), ` +
      `${toolchain.packageManager} workspace`,
  );
  for (const warning of requestWarnings(request, flavour)) {
    reporter.note(chalk.yellow(warning));
    warnings.push(warning);
  }

  let nativeConfigMethod = "not run";

  if (!request.skipBuild) {
    if (drawsLauncherAssets(request)) {
      reporter.begin("assets");
      const outcome = await generateAssets(context, request.platform);
      if (!outcome.ran) {
        reporter.skip(outcome.reason);
        skipped.push({ step: "assets", reason: outcome.reason });
      }
    }

    reporter.begin("web");

    // The app's own build script failing is not a Capuchoo failure, and until
    // now it was reported as a dead end. If there is already build output on
    // disk, publishing it is one flag away - worth saying, because the
    // alternative is reading somebody else's TypeScript errors and concluding
    // the deploy tool is broken.
    const web = await buildWeb(context, request.project.build).catch((error: unknown) => {
      throw new Error(describeBuildFailure(error, request), { cause: error });
    });

    if (web.ran) reporter.note(web.via);

    reporter.begin("native-config");
    const nativeConfig = await applyNativeConfig({
      appDir: request.appDir,
      androidDir: request.project.androidDir,
      iosDir: request.project.iosDir,
      flavour,
      env,
      platform: request.platform,
      runOptions,
    });
    nativeConfigMethod = nativeConfig.method;

    if (nativeConfig.method === "trapeze") {
      // Said only when it did something. Trapeze exits 0 on a config it does not
      // recognise, so reporting the method is not reporting the outcome.
      if (nativeConfig.warning) {
        reporter.note(chalk.yellow(nativeConfig.warning));
        warnings.push(nativeConfig.warning);
      } else {
        reporter.note("Trapeze applied the flavour configuration");
      }
    } else {
      reporter.note(
        `Built-in configuration (${nativeConfig.reason}): ` +
          `${nativeConfig.changed.length} file(s) updated`,
      );
      if (flavour.trapezeConfig || request.platform === "ios") {
        for (const limitation of builtinConfigLimitations(request.platform)) {
          warnings.push(limitation);
        }
      }
    }

    reporter.begin("sync");
    const nativeDir =
      request.platform === "ios" ? request.project.iosDir : request.project.androidDir;
    const sync = await syncCapacitor(context, request.platform, {
      dir: nativeDir,
      required: request.kind === "native",
    });
    if (!sync.ran) {
      reporter.skip(sync.reason);
      skipped.push({ step: "sync", reason: sync.reason });
      if (fs.existsSync(path.resolve(request.appDir, nativeDir))) {
        warnings.push(
          "Capacitor sync did not run, so the native project may still hold the " +
            "previous build's web assets",
        );
      }
    }
  } else {
    skipped.push({ step: "build", reason: "--skip-build" });
  }

  let artifact: DeployArtifact | null = null;

  if (request.kind === "ota") {
    reporter.begin("bundle");
    const webDir = path.resolve(request.appDir, request.project.webDir);
    const outFile = path.join(
      bundleDir(request),
      bundleFileName(request.project.appId, state.version),
    );
    const bundle = createBundleZip({ webDir, outFile });
    const maps = bundle.sourceMaps.length
      ? `, ${bundle.sourceMaps.length} source maps kept out of it`
      : "";
    reporter.note(
      `${bundle.fileCount} files, ${formatBytes(bundle.byteSize)} -> ` +
        `${request.dryRun ? bundle.zipPath : path.basename(bundle.zipPath)}${maps}`,
    );
    artifact = {
      kind: "ota",
      filePath: bundle.zipPath,
      byteSize: bundle.byteSize,
      fileCount: bundle.fileCount,
      sourceMaps: bundle.sourceMaps.map((entry) => ({ path: entry.name, file: entry.source })),
    };
  } else {
    reporter.begin("compile");
    const androidDir = path.resolve(request.appDir, request.project.androidDir);

    // Which flavour, decided before Gradle runs: naming it builds one variant
    // instead of every flavour, and the wrong one would ship a different
    // applicationId to real devices.
    const flavors = readProductFlavors(androidDir);
    const choice = chooseFlavor({
      flavors,
      requested: request.flavor,
      environment: request.environment,
    });

    if (choice.kind === "ambiguous") {
      throw new Error(describeAmbiguousFlavor(choice.flavors, request.environment));
    }

    const flavor = choice.kind === "chosen" ? choice.flavor : undefined;
    if (flavor)
      reporter.note(`flavour ${flavor} (${choice.kind === "chosen" ? choice.because : ""})`);

    const stripped = stripSourceMaps(androidWebAssets(androidDir));
    if (stripped) reporter.note(`${stripped} source maps kept out of the binary`);

    await assembleAndroid(androidDir, request.buildType, runOptions, flavor);
    const built = collectAndroidArtifact(
      androidDir,
      request.buildType,
      request.allowUnsigned,
      flavor,
    );
    reporter.note(
      `${path.basename(built.apkPath)}, ${formatBytes(built.byteSize)}` +
        (built.signed ? "" : " (unsigned)"),
    );
    if (!built.signed) {
      warnings.push("This artefact is not signed. Android will not install it as-is.");
    }
    artifact = {
      kind: "native",
      filePath: built.apkPath,
      byteSize: built.byteSize,
      signed: built.signed,
      sourceMaps: findSourceMaps(path.resolve(request.appDir, request.project.webDir)),
    };
  }

  // The version code is persisted only once the artefact exists, so a failed
  // build does not consume a build number.
  if (request.kind === "native" && !request.dryRun) {
    writeVersionCodes(request.appDir, request.project, state.codes);
  }

  return {
    version: state.version,
    versionCode: state.versionCode,
    environment: request.environment,
    artifact,
    nativeConfigMethod,
    warnings,
    skipped,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

/** Turns a pipeline failure into something worth printing. */
export function describeFailure(error: unknown, appDir: string): string {
  if (error instanceof CommandError) {
    return `${error.message}\n\n  Full output: ${path.join(appDir, DEPLOY_LOG_FILE)}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * A build failure, plus the way past it when there is one.
 *
 * The command that failed belongs to the application, not to Capuchoo - a
 * typecheck against a dependency that is not installed, most often. Reported
 * bare, it reads as "the deploy tool broke", and the flag that publishes the
 * build output already on disk is not mentioned anywhere near the error.
 *
 * Only suggested when that output actually exists. Pointing at --skip-build
 * with an empty webDir would just move the failure one step later.
 */
export function describeBuildFailure(error: unknown, request: DeployRequest): string {
  // Through describeFailure, so a CommandError keeps its "Full output" log path -
  // wrapping the error in a plain one dropped that, and the log is where the rest
  // of the build output is.
  const message = describeFailure(error, request.appDir);
  const webDir = path.resolve(request.appDir, request.project.webDir);

  if (!fs.existsSync(webDir) || fs.readdirSync(webDir).length === 0) return message;

  return (
    `${message}\n\n` +
    `  That command is your app's, not Capuchoo's. ${request.project.webDir} already holds a\n` +
    "  build, so to publish it as it is:\n\n" +
    `    capuchoo deploy ${request.kind} --channel ${request.channel} --skip-build\n\n` +
    "  Or set build.command in .capuchoo/project.json to something that works."
  );
}
