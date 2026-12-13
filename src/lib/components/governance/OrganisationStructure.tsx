import { HistoryView } from "@/lib/components/HistoryView";
import { useState, useMemo } from "react";
import {
  Building2,
  Search,
  Users,
  History,
  Network,
  ArrowDown,
  ArrowUp,
  ArrowRight,
  CircleDot,
  UserCheck,
  Briefcase,
  GitBranch,
} from "lucide-react";
import { useIMS } from "../../ims-context";
import type { UserAccount, Department } from "../../ims-types";
import {
  INITIAL_POSITIONS,
  INITIAL_ASSIGNMENT_HISTORY,
  DATAFLOW_LANES,
} from "../../data/org-structure";
import type { OrgChartNode } from "../../types/org-structure";

/* ---- helpers ---- */

function buildOrgTree(users: UserAccount[]): OrgChartNode[] {
  const byId = new Map<string, UserAccount>();
  users.forEach((u) => byId.set(u.id, u));

  const buildNode = (u: UserAccount): OrgChartNode => {
    const reportsToName = u.supervisorId ? byId.get(u.supervisorId)?.name : undefined;
    const reportsToPosition = u.supervisorId ? byId.get(u.supervisorId)?.position : undefined;
    const directReports = users.filter((c) => c.supervisorId === u.id).map(buildNode);
    const node: OrgChartNode = {
      user: {
        id: u.id,
        employeeId: u.employeeId,
        name: u.name,
        role: u.role,
        jobTitle: u.jobTitle,
        departmentId: u.departmentId,
      },
      reportsTo: u.supervisorId ?? null,
      directReports,
    };
    if (u.position !== undefined) node.user.position = u.position;
    if (reportsToName !== undefined) node.reportsToName = reportsToName;
    if (reportsToPosition !== undefined) node.reportsToPosition = reportsToPosition;
    return node;
  };

  // Roots report to no one (ED) or to a missing supervisor
  const roots = users.filter((u) => !u.supervisorId || !byId.has(u.supervisorId));
  return roots.map(buildNode);
}

function TreeNode({ node, depth }: { node: OrgChartNode; depth: number }) {
  const [expanded, setExpanded] = useState(depth < 2);
  const hasChildren = node.directReports.length > 0;
  return (
    <div className="space-y-1">
      <div
        className="flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg border border-border bg-card hover:border-primary/30 transition-colors"
        style={{ marginLeft: depth * 18 }}
      >
        {hasChildren ? (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="text-muted-foreground hover:text-foreground"
            aria-label={expanded ? "Collapse" : "Expand"}
          >
            <GitBranch className="w-3.5 h-3.5" />
          </button>
        ) : (
          <CircleDot className="w-3.5 h-3.5 text-muted-foreground/50" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[13px] text-foreground truncate">
              {node.user.name}
            </span>
            <span className="font-mono text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded">
              {node.user.employeeId}
            </span>
          </div>
          <div className="text-[11px] text-muted-foreground truncate">
            {node.user.position ?? node.user.jobTitle}
            {node.reportsToName ? ` · reports to ${node.reportsToName}` : ""}
          </div>
        </div>
        <span className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
          {node.user.role.replace(/_/g, " ")}
        </span>
      </div>
      {expanded &&
        node.directReports.map((child) => (
          <TreeNode key={child.user.id} node={child} depth={depth + 1} />
        ))}
    </div>
  );
}

function StaffDirectoryRow({ u, dept }: { u: UserAccount; dept?: Department }) {
  const multi = u.secondaryDepartments && u.secondaryDepartments.length > 0;
  return (
    <div className="grid grid-cols-12 gap-2 py-2 px-2.5 rounded-lg hover:bg-muted/40 text-[13px] items-center">
      <div className="col-span-3 flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">
          {u.name
            .split(" ")
            .map((n) => n[0])
            .slice(0, 2)
            .join("")}
        </div>
        <div className="min-w-0">
          <div className="font-semibold text-foreground truncate">{u.name}</div>
          <div className="font-mono text-[10px] text-muted-foreground">{u.employeeId}</div>
        </div>
      </div>
      <div className="col-span-3 text-muted-foreground truncate">{u.position ?? u.jobTitle}</div>
      <div className="col-span-2 text-muted-foreground truncate">{dept?.name ?? "—"}</div>
      <div className="col-span-2 text-muted-foreground truncate">
        {u.supervisorId ? "Reports to manager" : "Top-level"}
        {multi && (
          <span className="ml-1 text-[9px] px-1 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-semibold">
            Multi-dept
          </span>
        )}
      </div>
      <div className="col-span-2 text-right text-muted-foreground truncate">
        {u.employmentStatus}
      </div>
    </div>
  );
}

const dirIcon = {
  downward: ArrowDown,
  upward: ArrowUp,
  horizontal: ArrowRight,
};
const dirColor = {
  downward: "text-blue-600",
  upward: "text-emerald-600",
  horizontal: "text-amber-600",
};

/* ---- main component ---- */

export function OrganisationStructure() {
  const { state } = useIMS();
  const [query, setQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState<string>("all");
  const [tab, setTab] = useState<"chart" | "directory" | "history" | "dataflow">("chart");

  const tree = useMemo(() => buildOrgTree(state.users), [state.users]);
  const positions = INITIAL_POSITIONS;
  const assignmentHistory = INITIAL_ASSIGNMENT_HISTORY;

  const vacantCount = positions.filter((p) => p.status === "vacant").length;
  const multiDeptUsers = state.users.filter(
    (u) => u.secondaryDepartments && u.secondaryDepartments.length > 0,
  );

  const filteredUsers = useMemo(() => {
    return state.users.filter((u) => {
      const matchesQuery = query
        ? (u.name + u.employeeId + (u.position ?? "") + u.jobTitle)
            .toLowerCase()
            .includes(query.toLowerCase())
        : true;
      const matchesDept = deptFilter === "all" || u.departmentId === deptFilter;
      return matchesQuery && matchesDept;
    });
  }, [state.users, query, deptFilter]);

  return (
    <div className="space-y-4">
      {/* tabs */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {[
          { id: "chart", label: "Reporting Hierarchy", icon: Network },
          { id: "directory", label: "Staff Directory", icon: Users },
          { id: "history", label: "Assignment History", icon: History },
          { id: "dataflow", label: "Information Flow", icon: GitBranch },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors ${
                tab === t.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground uppercase">Departments</div>
          <div className="text-lg font-bold text-foreground">{state.departments.length}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground uppercase">Personnel</div>
          <div className="text-lg font-bold text-foreground">{state.users.length}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground uppercase">Vacant Positions</div>
          <div className="text-lg font-bold text-amber-600">{vacantCount}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground uppercase">Multi-Dept Staff</div>
          <div className="text-lg font-bold text-emerald-600">{multiDeptUsers.length}</div>
        </div>
      </div>

      {/* ---- Reporting hierarchy ---- */}
      {tab === "chart" && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <div className="flex items-center gap-2 mb-2">
            <Building2 className="w-4 h-4 text-primary" />
            <h3 className="text-[15px] font-bold text-foreground">Organisational Reporting Tree</h3>
          </div>
          <p className="text-[12px] text-muted-foreground mb-3">
            Executive Director → department leads & administrators → supervisors → employees. Expand
            nodes to see reporting lines. Multi-department staff appear under their primary
            department.
          </p>
          {tree.map((root) => (
            <TreeNode key={root.user.id} node={root} depth={0} />
          ))}

          {/* vacant positions */}
          <div className="mt-4 pt-3 border-t border-border">
            <div className="flex items-center gap-2 mb-2">
              <Briefcase className="w-3.5 h-3.5 text-amber-600" />
              <h4 className="text-[13px] font-bold text-foreground">Vacant Positions</h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {positions
                .filter((p) => p.status === "vacant")
                .map((p) => {
                  const dept = state.departments.find((d) => d.id === p.departmentId);
                  return (
                    <div
                      key={p.id}
                      className="rounded-lg border border-dashed border-amber-400/60 bg-amber-50/50 dark:bg-amber-950/20 p-2.5"
                    >
                      <div className="text-[13px] font-semibold text-foreground">{p.title}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {dept?.name ?? "—"}
                        {p.team ? ` · ${p.team}` : ""}
                      </div>
                      <div className="text-[10px] text-amber-600 font-semibold mt-1 flex items-center gap-1">
                        <CircleDot className="w-3 h-3" /> Vacant — awaiting assignment
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ---- Staff directory ---- */}
      {tab === "directory" && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, ID, position…"
                className="w-full pl-8 pr-3 py-2 text-[13px] border border-border rounded-lg bg-background focus:ring-1 focus:ring-ring focus:outline-none"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-2 text-[13px] border border-border rounded-lg bg-background focus:ring-1 focus:ring-ring focus:outline-none"
            >
              <option value="all">All Departments</option>
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-12 gap-2 text-[10px] uppercase font-semibold text-muted-foreground border-b border-border pb-1.5 px-2.5">
            <div className="col-span-3">Employee</div>
            <div className="col-span-3">Position</div>
            <div className="col-span-2">Department</div>
            <div className="col-span-2">Reporting</div>
            <div className="col-span-2 text-right">Status</div>
          </div>
          <div className="space-y-0.5">
            {filteredUsers.map((u) => {
              const dept = state.departments.find((d) => d.id === u.departmentId);
              return <StaffDirectoryRow key={u.id} u={u} {...(dept ? { dept } : {})} />;
            })}
            {filteredUsers.length === 0 && (
              <div className="text-center py-8 text-[13px] text-muted-foreground">
                No staff match your search.
              </div>
            )}
          </div>

          {multiDeptUsers.length > 0 && (
            <div className="mt-3 pt-3 border-t border-border">
              <div className="flex items-center gap-2 mb-2">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                <h4 className="text-[13px] font-bold text-foreground">
                  Multi-Department Assignments
                </h4>
              </div>
              <p className="text-[11px] text-muted-foreground mb-2">
                These staff hold one employee account with authorised secondary department
                assignments — no duplicate accounts.
              </p>
              <div className="space-y-2">
                {multiDeptUsers.map((u) => {
                  const primary = state.departments.find((d) => d.id === u.departmentId);
                  return (
                    <div
                      key={u.id}
                      className="rounded-lg border border-emerald-300/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-2.5"
                    >
                      <div className="text-[13px] font-semibold text-foreground">{u.name}</div>
                      <div className="text-[11px] text-muted-foreground mb-1.5">
                        {u.employeeId} · {u.position}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="text-[10px] px-2 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                          Primary: {primary?.name}
                        </span>
                        {u.secondaryDepartments?.map((s, i) => {
                          const sd = state.departments.find((d) => d.id === s.departmentId);
                          return (
                            <span
                              key={i}
                              className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-semibold"
                            >
                              Secondary: {sd?.name ?? s.departmentId} ({s.jobTitle})
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---- Assignment history ---- */}
      {tab === "history" && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <History className="w-4 h-4 text-primary" />
            <h3 className="text-[15px] font-bold text-foreground">
              Assignment & Reporting History
            </h3>
          </div>
          <p className="text-[12px] text-muted-foreground mb-3">
            Complete audit trail of department transfers, supervisor changes, acting appointments
            and secondary assignments. Historical records are preserved — positions may be vacant
            until a person is assigned.
          </p>
          <HistoryView section="assignment" rows={assignmentHistory} entry={(r) => String(r.id)}>
            {(visible) => (
              <div className="space-y-2">
                {visible
                  .slice()
                  .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
                  .map((h) => (
                    <div
                      key={h.id}
                      className="rounded-lg border border-border bg-card p-3 text-[12px]"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">{h.employeeName}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {h.employeeId}
                          </span>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-primary/10 text-primary font-semibold uppercase">
                          {h.changeType}
                        </span>
                      </div>
                      <div className="text-muted-foreground mt-1">
                        {h.departmentName && <div>Department: {h.departmentName}</div>}
                        {h.oldSupervisorName && h.newSupervisorName && (
                          <div>
                            Supervisor: {h.oldSupervisorName} → {h.newSupervisorName}
                          </div>
                        )}
                        {h.newSupervisorName && !h.oldSupervisorName && (
                          <div>Assigned to: {h.newSupervisorName}</div>
                        )}
                        {h.actingRole && <div>Acting role: {h.actingRole}</div>}
                        {h.startDate && (
                          <div>
                            Period: {h.startDate}
                            {h.endDate ? ` to ${h.endDate}` : " (ongoing)"}
                          </div>
                        )}
                        {h.reason && <div className="mt-1 italic">Reason: {h.reason}</div>}
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-1.5 pt-1.5 border-t border-border/60">
                        Recorded {h.recordedAt} by {h.recordedBy}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </HistoryView>
        </div>
      )}

      {/* ---- Information flow ---- */}
      {tab === "dataflow" && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <GitBranch className="w-4 h-4 text-primary" />
            <h3 className="text-[15px] font-bold text-foreground">
              Organisational Information Flow
            </h3>
          </div>
          <p className="text-[12px] text-muted-foreground mb-2">
            How priorities, evidence and escalations move through Edunite2Serve. Routine matters
            follow the assigned reporting line; approval authority is set by the authority matrix,
            not seniority; confidential and urgent matters use designated escalation routes.
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {DATAFLOW_LANES.map((lane) => {
              const Icon = dirIcon[lane.direction];
              const color = dirColor[lane.direction];
              return (
                <div key={lane.id} className="rounded-lg border border-border bg-background/50 p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className={`w-4 h-4 ${color}`} />
                    <h4 className="text-[13px] font-bold text-foreground">{lane.label}</h4>
                  </div>
                  <ol className="space-y-1.5">
                    {lane.items.map((item, i) => (
                      <li key={i} className="flex gap-2 text-[12px] text-muted-foreground">
                        <span className={`font-bold ${color}`}>{i + 1}.</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
          <div className="mt-2 pt-2 border-t border-border text-[11px] text-muted-foreground">
            <strong className="text-foreground">Routing rules:</strong> routine matters follow the
            assigned reporting line · approval authority is determined by the approval matrix, not
            seniority alone · confidential and urgent matters use designated escalation routes · all
            submissions and escalations preserve their history and evidence.
          </div>
        </div>
      )}
    </div>
  );
}
