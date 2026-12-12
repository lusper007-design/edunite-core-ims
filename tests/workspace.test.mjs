import { expect, test } from "bun:test";
import { canAccessTab, resolveLauncherModules } from "../src/lib/components/launcher-modules.ts";
import { STAFF_APPS } from "../src/lib/components/staff-apps.ts";

test("Staff can reach every personal section, including messages", () => {
  expect(STAFF_APPS.map((app) => app.tabKey).sort()).toEqual([
    "attendance",
    "leave",
    "messages",
    "my-tasks",
    "overview",
    "reports",
    "scope-of-work",
  ]);
});
test("Only authorised roles can open administration applications", () => {
  const admin = resolveLauncherModules("super-admin", "system_admin");
  expect(admin).toHaveLength(9);
  for (const { id } of admin) {
    expect(canAccessTab(id, "system_admin")).toBe(true);
    expect(canAccessTab(id, "employee")).toBe(false);
    expect(canAccessTab(id, "partner")).toBe(false);
  }
});
test("Staff and restricted accounts cannot open private lead tabs by URL", () => {
  for (const app of ["hr-employees", "finance-invoices", "exec-leads", "vlc-overview"]) {
    expect(canAccessTab(app, "employee")).toBe(false);
    expect(canAccessTab(app, "suspended")).toBe(false);
  }
});
test("Finance can return from invoices to the overview from its own launcher", () => {
  const apps = resolveLauncherModules("finance-invoices", "management_finance");
  expect(apps[0].id).toBe("finance-overview");
  expect(apps.filter((app) => app.id === "finance-overview")).toHaveLength(1);
});
