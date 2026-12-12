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

import { notificationNavTarget } from "../src/lib/notification-routing.ts";
test("Inbox notifications open the selected conversation or report on internal dashboards", () => {
  for (const [record_type, tab] of [
    ["inbox_chat", "inbox-chat:Sam"],
    ["inbox_report", "inbox-reports:Sam"],
  ]) {
    expect(notificationNavTarget({ record_type, record_id: "Sam" }).tab).toBe(tab);
    for (const role of [
      "employee",
      "vlc_lead",
      "hr_lead",
      "finance_lead",
      "meal_lead",
      "executive_director",
      "executive_support",
      "regional_field_trainer",
      "system_admin",
    ])
      expect(canAccessTab(tab, role)).toBe(true);
    for (const role of ["partner", "auditor", "unassigned", "suspended"])
      expect(canAccessTab(tab, role)).toBe(false);
  }
  expect(notificationNavTarget({ notification_type: "leave_submission" }, { hr: true }).tab).toBe(
    "hr-leave",
  );
  expect(
    notificationNavTarget({ notification_type: "leave_confirmation" }, { hr: true }).staffSection,
  ).toBe("leave");
});

import { shouldReloadModule } from "../src/lib/module-recovery.ts";
test("Deployment recovery retries only an asset load failure and bounds reloads", () => {
  const cache = new Map();
  const storage = { getItem: (k) => cache.get(k), setItem: (k, v) => cache.set(k, v) };
  const error = new TypeError("Failed to fetch dynamically imported module: /assets/app-old.js");
  expect(shouldReloadModule(new Error("Unauthorised"), storage, 1000)).toBe(false);
  expect(shouldReloadModule(error, storage, 1000)).toBe(true);
  expect(shouldReloadModule(error, storage, 2000)).toBe(false);
  expect(shouldReloadModule(error, storage, 62000)).toBe(true);
  expect(
    shouldReloadModule(
      error,
      {
        getItem() {
          throw Error("Denied");
        },
      },
      62000,
    ),
  ).toBe(false);
});
