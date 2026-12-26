import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const APP_ID = "com.acme.app";

const windows = process.platform === "win32";

const FILES: Record<string, string> = {
  "package.json": `{\n  "name": "acme",\n  "version": "1.0.0"\n}\n`,
  "version-code.json": `{\n  "dev": 4,\n  "staging": 1,\n  "prod": 1\n}\n`,
  ".gitignore": "node_modules\ndist\ncapuchoo-deploy.log\nandroid/app/build\n",
  ".gitattributes": "* -text\n",
  ".capuchoo/project.json": JSON.stringify({
    version: 2,
    appId: APP_ID,
    cloudAppId: "app-1",
    appName: "Acme",
    webDir: "dist",
    androidDir: "android",
    iosDir: "ios",
    versionCodeFile: "version-code.json",
    build: { command: "acme-web" },
  }),
  "build/dev/.env.dev": `VITE_APP_ID=${APP_ID}\nVITE_APP_NAME=Acme Dev\nVITE_UPDATE_API_URL=http://updates.test\n`,
  "build/dev/assets/icon.png": "artwork",
  "android/app/build.gradle": `applicationId "${APP_ID}"\nversionCode 4\nversionName "1.0.0"\n`,
  "android/app/capacitor.build.gradle": "// plugins\n",
  "android/app/src/main/AndroidManifest.xml": "<manifest/>\n",
  "android/app/src/main/res/values/strings.xml": `<resources>\n  <string name="app_name">Acme</string>\n</resources>\n`,
  "android/app/src/main/res/mipmap-hdpi/ic_launcher.png": "icon",
};

const WEB = `
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", JSON.parse(readFileSync("package.json", "utf8")).version);
`;

const ASSETS = `
const res = "android/app/src/main/res";
mkdirSync(res + "/mipmap-xxhdpi", { recursive: true });
writeFileSync(res + "/mipmap-hdpi/ic_launcher.png", "redrawn");
writeFileSync(res + "/mipmap-xxhdpi/ic_launcher_round.png", "added");
writeFileSync("android/app/src/main/AndroidManifest.xml", "<manifest></manifest>");
console.log("CREATE android icon");
`;

const SYNC = `
writeFileSync("android/app/capacitor.build.gradle", "// plugins, written again\\n");
writeFileSync("android/capacitor.settings.gradle", "// added\\n");
`;

const GRADLE = `
if (existsSync("../fail-gradle")) {
  console.error("Compilation failed");
  process.exit(1);
}
mkdirSync("app/build/outputs/apk/debug", { recursive: true });
writeFileSync("app/build/outputs/apk/debug/app-debug.apk", readFileSync("app/build.gradle"));
`;

/** A tool the deploy calls, as a script Windows and Unix can both start. */
function writeTool(file: string, body: string) {
  const script = `${file}.mjs`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    script,
    `import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";\n${body}`,
  );
  const name = path.basename(script);
  if (windows) fs.writeFileSync(`${file}.cmd`, `@node "%~dp0${name}" %*\r\n`);
  else
    fs.writeFileSync(file, `#!/bin/sh\nexec node "$(dirname "$0")/${name}" "$@"\n`, {
      mode: 0o755,
    });
}

/**
 * A committed Capacitor app whose build tools are small scripts that write what the real ones do,
 * so a deploy can run from end to end.
 */
export function throwawayApp() {
  const appDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "capuchoo-app-")));
  const write = (name: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(appDir, name)), { recursive: true });
    fs.writeFileSync(path.join(appDir, name), content);
  };
  for (const [name, content] of Object.entries(FILES)) write(name, content);
  const bin = path.join(appDir, "node_modules/.bin");
  writeTool(path.join(bin, "acme-web"), WEB);
  writeTool(path.join(bin, "capacitor-assets"), ASSETS);
  writeTool(path.join(bin, "cap"), SYNC);
  writeTool(path.join(appDir, "android/gradlew"), GRADLE);
  if (windows)
    fs.renameSync(
      path.join(appDir, "android/gradlew.cmd"),
      path.join(appDir, "android/gradlew.bat"),
    );

  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@acme.test", ...args], {
      cwd: appDir,
      encoding: "utf8",
    });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "--no-verify", "-m", "app");

  return {
    appDir,
    write,
    status: () => git("status", "--porcelain", "--untracked-files=all"),
    commit: () => {
      git("add", "-A");
      git("commit", "-q", "--no-verify", "-m", "more");
    },
    remove: () => fs.rmSync(appDir, { recursive: true, force: true }),
  };
}
