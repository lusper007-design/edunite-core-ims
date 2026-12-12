import { ConnectedInbox } from "../inbox/ConnectedInbox";
/**
 * StaffReportsTab — "Reports & Submissions" for the Regular Staff Dashboard.
 *
 * Two sections:
 *  1. Forms from HR — evaluation forms HR assigned to the staff member.
 *  2. Operational Reporting — the existing ReportingHub (SoW, operational
 *     reports to Leads, assigned actions, lead inboxes).
 */
import { useState } from "react";
import { FileText, Send } from "lucide-react";
import { SubTabs } from "../ui-primitives";
import { StaffHrForms } from "./StaffHrForms";
import { ReportingHub } from "../ReportingHub";

const TABS = [
  { id: "inbox", label: "Report inbox", icon: Send },
  { id: "hr-forms", label: "Forms from HR", icon: FileText },
  { id: "reporting", label: "Operational Reporting", icon: Send },
];

export function StaffReportsTab() {
  const [tab, setTab] = useState("inbox");
  return (
    <div className="space-y-5">
      <SubTabs
        tabs={TABS.map((t) => ({ id: t.id, label: t.label }))}
        active={tab}
        onChange={setTab}
      />
      {tab === "inbox" && <ConnectedInbox />}
      {tab === "hr-forms" && <StaffHrForms />}
      {tab === "reporting" && <ReportingHub />}
    </div>
  );
}
