import { useEffect, useRef } from "react";
export const person = new URLSearchParams(location.search).get("person") || "Sam";
const call = async (op, payload = {}) => {
  const res = await fetch("/local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ person, op, payload }),
  });
  const result = await res.json();
  if (
    !result.error &&
    [
      "send",
      "taskWrite",
      "emis_task_comment",
      "emis_notification_action",
      "submit",
      "forward",
      "resubmit",
      "return",
      "accept",
      "approve",
      "comment",
      "review",
      "reject",
    ].includes(op)
  )
    bus.postMessage("changed");
  return result;
};
const bus = new BroadcastChannel("local-inbox");
export function useRealtimeTable(_table, options) {
  const ref = useRef(options);
  ref.current = options;
  useEffect(() => {
    const run = () => ref.current?.onChange?.();
    bus.addEventListener("message", run);
    return () => bus.removeEventListener("message", run);
  }, []);
}
export const useRealtimeData = useRealtimeTable;
export const useNavigate = () => () => {};
export const useServerFn = (f) => f;
export const Link = "a";
const uid = async () => ({ ...(await call("uid")).data, email: person + "@example.invalid" });
function from(table) {
  const args = {};
  let single = false;
  const chain = new Proxy(
    {},
    {
      get(_, key) {
        if (key === "then")
          return (ok, fail) => {
            if (location.search.includes("mealQA") && table === "emis_staff" && !single)
              return ok({
                data: [
                  { staff_id: "Sam", full_name: "Field Collector", position: "Collector" },
                  {
                    staff_id: "Eden",
                    full_name: "Executive Reviewer",
                    position: "Executive Director",
                  },
                ],
              });
            if (location.search.includes("mealQA") && table === "meal_data_forms")
              return ok({ data: JSON.parse(sessionStorage.getItem("forms") || "[]"), error: null });
            if (location.search.includes("mealQA") && table === "emis_departments")
              return ok({ data: [{ code: "MEAL", name: "MEAL" }] });
            if (location.search.includes("mealQA") && table === "emis_executive_reports")
              return ok({
                data: [
                  {
                    id: "one",
                    author: { full_name: "Mia" },
                    title: "Annual report " + "Long".repeat(20),
                    department_code: "MEAL",
                    created_at: "2026-12-14",
                    status: "submitted",
                    period_label: "January through December 2026",
                    executive_summary: "Complete narrative",
                  },
                ],
              });
            if (table === "emis_notifications") return call("bell", args).then(ok, fail);
            if (new URLSearchParams(location.search).has("taskQA")) {
              if (table === "emis_staff_tasks")
                return call(args.write ? "taskWrite" : "taskRead", args).then(ok, fail);
              if (table === "emis_staff" && !single) return call("team", {}).then(ok, fail);
            }
            if (!args.write && new URLSearchParams(location.search).has("historyQA")) {
              if (table === "emis_cross_dept_requests")
                return ok({
                  data: ["Trip Money", "Workshop"].map((title, i) => ({
                    id: String(i),
                    title,
                    reference: "E2S-FIN-2026-F219C895-B90",
                    amount: 25000,
                    currency: "MWK",
                    created_at: "2026-12-12",
                    status: i
                      ? "Approved by Executive Director"
                      : person === "Eden"
                        ? "Forwarded to Executive Director"
                        : "Submitted",
                    description: "We need money for transport.",
                    originating_department_code: "VLC",
                    supporting_docs: [
                      {
                        name: "Transport-supporting-document-2026-12-13.pdf",
                        storagePath: "demo/transport.pdf",
                      },
                    ],
                    comments:
                      person === "Val"
                        ? []
                        : [
                            {
                              author: "Finance Lead",
                              at: "2026-12-13",
                              message: "Checking the budget",
                            },
                          ],
                  })),
                });
              if (table === "emis_attendance_records")
                return ok({
                  data: [
                    {
                      attendance_id: "1",
                      attendance_date: "2026-12-12",
                      time_in: "07:00",
                      status: "present",
                    },
                  ],
                });
            }
            if (args.write)
              return ok({ error: { message: "Outside the local reporting sandbox" } });
            if (!single && new URLSearchParams(location.search).has("mobileQA")) {
              if (table === "emis_staff")
                return ok({
                  data: [
                    {
                      staff_id: "Val",
                      full_name: "Val Alexandria Long-Surname",
                      department_code: "VLC",
                      position: "VLC Lead",
                      status: "active",
                    },
                  ],
                  error: null,
                });
              if (table === "emis_staff_tasks")
                return ok({
                  data: ["todo", "pending_review"].map((progression, i) => ({
                    task_id: String(i),
                    title: i ? "Budget review" : "Monthly report",
                    progression,
                    staff_id: "Val",
                    assigned_to_staff_id: "Val",
                    due_date: "2027-01-31",
                    description: "Details".repeat(25),
                    department_code: "VLC",
                    priority: "medium",
                    comments: [
                      {
                        id: "one",
                        author: "Val Alexandria Long-Surname",
                        text: "Comment".repeat(20),
                        createdAt: "2026-12-12T12:00:00Z",
                      },
                    ],
                  })),
                  error: null,
                });
            }
            if (single && ["emis_staff_auth_bindings", "emis_staff"].includes(table))
              return ok({
                data: {
                  staff_id: person,
                  full_name: person,
                  status: "active",
                  department_name: "Test",
                  position: "Staff",
                },
              });
            return ok({ data: single ? null : [], error: null, count: 0 });
          };
        return (a, b) => {
          if (table === "meal_data_forms" && key === "insert")
            sessionStorage.setItem(
              "forms",
              JSON.stringify([{ ...a, id: "form1", created_at: new Date().toISOString() }]),
            );
          if (key === "maybeSingle" || key === "single") single = true;
          if (["insert", "delete", "upsert", "update"].includes(key)) args.write = true;
          if (table === "emis_staff_tasks") {
            if (key === "insert" || key === "update") args[key] = a;
            if (key === "eq") args[a] = b;
          }
          if (key === "eq" && a === "notification_id") args.id = b;
          return chain;
        };
      },
    },
  );
  return chain;
}
export const supabase = {
  from,
  auth: {
    getUser: async () => ({ data: { user: await uid() } }),
    getSession: async () => ({ data: { session: { user: await uid() } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => ({}),
  },
  rpc: async (fn, args) => {
    if (fn === "emis_personal_history" && new URLSearchParams(location.search).has("historyQA"))
      return call("personalHistory", args);
    if (fn === "emis_current_staff_id") return { data: person };
    if (["emis_notification_action", "emis_task_comment"].includes(fn)) return call(fn, args);
    if (fn === "emis_inbox_action") return call(args.op, args.payload);
    if (fn === "emis_reporting_workspace")
      return {
        data: {
          staffId: person,
          routes: [],
          scopeOfWork: [],
          assignedActions: [],
          operationalReports:
            person === "Val"
              ? [
                  {
                    id: "prior",
                    created_at: "2026-11-22",
                    title: "Earlier VLC report",
                    author_staff_id: "Val",
                    recipient_staff_id: "Eden",
                    recipient_name: "Eden",
                    status: "reviewed",
                    feedback: "Archived feedback",
                    summary: "Earlier submission",
                  },
                ]
              : [],
          executiveReports: [],
        },
      };
    return { data: [], error: null };
  },
  storage: {
    from: (bucket) => ({
      upload: async (path, f) =>
        call("upload", {
          path,
          bucket,
          bytes: await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(",")[1]);
            reader.readAsDataURL(f);
          }),
        }),
      download: async (path) => {
        const { data, error } = await call("download", { bucket, path });
        return {
          data: error ? null : new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]),
          error,
        };
      },
    }),
  },
};
