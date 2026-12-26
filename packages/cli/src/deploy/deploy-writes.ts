import fs from "node:fs";
import path from "node:path";

export interface ProjectPaths {
  appDir: string;
  versionCodeFile: string;
  androidDir: string;
  iosDir: string;
}

/** Written by the native configuration step, `cap sync`, or a flavour's Trapeze config. */
const ANDROID_FILES = [
  "app/build.gradle",
  "app/src/main/res/values/strings.xml",
  "app/src/main/AndroidManifest.xml",
  "app/capacitor.build.gradle",
  "capacitor.settings.gradle",
  "variables.gradle",
  "build.gradle",
];

const IOS_FILES = [
  "App/App/Info.plist",
  "App/App.xcodeproj/project.pbxproj",
  "App/Podfile",
  "App/Podfile.lock",
  "App/CapApp-SPM/Package.swift",
];

const ANDROID_ART = /^(ic_launcher(_round|_foreground|_background)?\.(png|xml)|splash\.png)$/;
const IOS_ART_SETS = ["AppIcon.appiconset", "Splash.imageset"];

/** The files a deploy may rewrite, whether or not each exists yet. */
export function filesDeployWrites(project: ProjectPaths): string[] {
  const android = path.resolve(project.appDir, project.androidDir);
  const ios = path.resolve(project.appDir, project.iosDir);
  return [
    path.join(project.appDir, "package.json"),
    path.resolve(project.appDir, project.versionCodeFile),
    ...ANDROID_FILES.map((file) => path.join(android, file)),
    ...IOS_FILES.map((file) => path.join(ios, file)),
  ];
}

/**
 * The launcher icons and splash screens there are now. `@capacitor/assets` rewrites them and adds
 * the sizes that are missing; matched by its own file names, so other artwork is never included.
 */
export function launcherArt(project: ProjectPaths): string[] {
  const res = path.resolve(project.appDir, project.androidDir, "app/src/main/res");
  const catalog = path.resolve(project.appDir, project.iosDir, "App/App/Assets.xcassets");
  return [
    ...directoriesIn(res).flatMap((dir) =>
      filesIn(dir).filter((file) => ANDROID_ART.test(path.basename(file))),
    ),
    ...IOS_ART_SETS.flatMap((set) => filesIn(path.join(catalog, set))),
  ];
}

const entriesIn = (dir: string) =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [];

const filesIn = (dir: string) =>
  entriesIn(dir)
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(dir, entry.name));

const directoriesIn = (dir: string) =>
  entriesIn(dir)
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(dir, entry.name));
