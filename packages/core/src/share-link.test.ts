import { describe, expect, it } from "vite-plus/test";
import { SHARE_LINK_LIMITS, apkFileName, isShareDuration } from "./share-link.js";

describe("how long a share link lasts", () => {
  it("is whole days inside the limits", () => {
    for (const days of [SHARE_LINK_LIMITS.minDays, 7, SHARE_LINK_LIMITS.maxDays])
      expect(isShareDuration(days)).toBe(true);
    for (const days of [0, -1, 91, 1.5, Number.NaN, "7", null, undefined])
      expect(isShareDuration(days)).toBe(false);
  });
});

describe("the name of a shared APK", () => {
  it("says which app and version it is", () => {
    expect(apkFileName("Lemma", "1.4.2")).toBe("Lemma-1.4.2.apk");
    expect(apkFileName("Field Sales", "2.0.0-rc.1")).toBe("Field-Sales-2.0.0-rc.1.apk");
  });

  it("keeps any script and drops what a path or a header would refuse", () => {
    expect(apkFileName("تطبيق المبيعات", "3.1")).toBe("تطبيق-المبيعات-3.1.apk");
    expect(apkFileName('../a"b\r\n;c/d', "1.0+7")).toBe("a-b-c-d-1.0-7.apk");
  });

  it("still names a file when the app name leaves nothing", () => {
    expect(apkFileName("///", "1.0")).toBe("app-1.0.apk");
    expect(apkFileName("", "")).toBe("app.apk");
  });
});
