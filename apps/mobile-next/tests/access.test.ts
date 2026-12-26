import { beforeEach, describe, expect, test } from "vite-plus/test";
import { useAccess } from "../src/shared/access/useAccess.js";
import { useVisibleTabs } from "../src/shared/composables/navigation/useVisibleTabs.js";
import { useWorkspace } from "../src/shared/workspace/useWorkspace.js";

const app = {
  id: "app-1",
  name: "Lowmaro",
  bundleId: "com.ayb.lowmaro",
  accountId: "https://capuchoo.test#user-1",
  iconUrl: null,
  organizationId: "org-1",
  role: "tester" as const,
  prodRole: "admin" as const,
  sharedBuildsFrom: null,
};

beforeEach(() => {
  useAccess().setOverride(null);
  useWorkspace().select(null);
});

describe("role override", () => {
  test("without an app or an override, the screens act as a viewer", () => {
    expect(useAccess().role.value).toBe("viewer");
  });

  test("the server's role applies until an override is chosen", () => {
    useWorkspace().select(app);
    const access = useAccess();
    expect(access.role.value).toBe("tester");
    expect(access.overridden.value).toBe(false);
  });

  test("an override can sit above the real role, and says so", () => {
    useWorkspace().select(app);
    const access = useAccess();
    access.setOverride("admin");
    expect(access.role.value).toBe("admin");
    expect(access.allows("developer")).toBe(true);
    expect(access.overridden.value).toBe(true);
  });

  test("choosing the real role is not marked as an override", () => {
    useWorkspace().select(app);
    const access = useAccess();
    access.setOverride("tester");
    expect(access.overridden.value).toBe(false);
  });
});

describe("sections offered", () => {
  const ids = () => useVisibleTabs().value.map((tab) => tab.id);

  test.each([
    ["viewer", ["overview", "builds"]],
    ["tester", ["overview", "builds", "sessions"]],
    ["developer", ["overview", "builds", "channels", "sessions", "errors"]],
    ["admin", ["overview", "builds", "channels", "sessions", "errors"]],
  ] as const)("%s sees %j", (role, expected) => {
    useAccess().setOverride(role);
    expect(ids()).toEqual(expected);
  });
});
