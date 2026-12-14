// EMIS Assistant knowledge base.
// Each entry pairs a set of trigger keywords with a helpful answer about the
// Edunite2Serve Integrated Management System. The assistant scores a user's
// question against every entry's keywords and returns the best match.

export interface EmisKbEntry {
  keywords: string[];
  answer: string;
  /**
   * Relative weight when several entries match. Entries generated from the live
   * launcher registry set 2, so a dashboard question is answered with the
   * applications that exist in the current build rather than a stored list.
   */
  priority?: number;
}

export const emisKnowledgeBase: EmisKbEntry[] = [
  {
    keywords: [
      "requisition",
      "finance request",
      "submit requisition",
      "financial request",
      "request money",
      "request fund",
      "fund request",
    ],
    answer:
      "To submit a financial requisition:\n1. Open the VLC Lead Dashboard → Finance Requests.\n2. Fill in the Requisition Title, Purpose/Justification, Requested Amount and Currency.\n3. Optionally attach a supporting document (PDF/image).\n4. Click Submit Requisition.\n\nThe request is routed to the CFO/Finance Lead and appears under “My Finance Requests” with a unique reference and status. The CFO then reviews, returns it for correction, or forwards it to the Executive Director for a decision.",
  },
  {
    keywords: [
      "cfo",
      "finance lead",
      "review requisition",
      "forward to ed",
      "forward to executive",
      "finance dashboard",
    ],
    answer:
      "The CFO / Finance Lead reviews requisitions from the Finance Lead Dashboard → Requisitions:\n• Open a requisition to see full details and attachments.\n• Record review comments.\n• Return for correction (sends it back to the VLC Lead with feedback).\n• Mark reviewed and Forward to Executive Director once the review is complete.\n\nThe same requisition reference is preserved through every stage.",
  },
  {
    keywords: [
      "executive director",
      "ed decision",
      "approve requisition",
      "reject requisition",
      "return for clarification",
      "exec approval",
      "ed approve",
      "ed reject",
    ],
    answer:
      "The Executive Director decides forwarded requisitions from the Executive Dashboard:\n• Approve — the requisition becomes eligible for an invoice request (approval is not payment).\n• Reject — stays in history; no invoice can be requested.\n• Return for Clarification — goes back to the CFO, who may request more info from the VLC Lead.\n\nThe decision, comments and timestamp are saved and made visible to both the CFO and the VLC Lead.",
  },
  {
    keywords: ["invoice request", "request invoice", "ed request invoice", "invoice from cfo"],
    answer:
      "After an approved requisition, the Executive Director can click “Request Invoice” from the requisition. This creates an invoice request linked to the original requisition and routes it to the CFO, who submits the actual invoice (number, date, amount and document) back to the ED. One requisition reference connects every stage.",
  },
  {
    keywords: [
      "invoice submission",
      "submit invoice",
      "cfo invoice",
      "upload invoice",
      "invoice document",
    ],
    answer:
      "The CFO submits an invoice from the Finance Lead Dashboard → Invoices:\n1. Open the invoice request received from the ED.\n2. Enter the Invoice Number, Invoice Date, Amount and Currency.\n3. Upload the actual invoice document.\n4. Click Submit Invoice to ED.\n\nThe ED can then open the original requisition, download the invoice, acknowledge receipt or send clarification comments. Receiving an invoice does not mark the requisition as paid.",
  },
  {
    keywords: ["my task", "where are my tasks", "tasks", "assign task", "task report", "my tasks"],
    answer:
      "Your tasks live on your dashboard under the Tasks / My Tasks section. VLC Leads assign tasks to team members; staff see assigned tasks, upload evidence and submit reports. You can filter by status (To Do, In Progress, Done) and open a task to add comments or attach documents.",
  },
  {
    keywords: [
      "attendance",
      "check in",
      "check out",
      "qr attendance",
      "clock in",
      "time in",
      "time out",
    ],
    answer:
      "Attendance is captured through the QR attendance system:\n• Staff scan a QR code (or check in manually) to record Time In and Time Out.\n• Sessions can be GPS-stamped for verification.\n• VLC Leads and HR can review attendance records and export reports from their dashboards.\n\nOpen the Attendance tab on your dashboard to view your own record.",
  },
  {
    keywords: [
      "leave",
      "leave request",
      "annual leave",
      "sick leave",
      "leave approval",
      "apply for leave",
    ],
    answer:
      "To request leave:\n1. Open your dashboard → Leave / Leave Requests.\n2. Choose the leave type (annual, sick, etc.), start and end dates, and add a reason.\n3. Submit the request.\n\nIt routes to your reporting line (VLC Lead / HR) for approval. You can track the status (Pending, Approved, Rejected) on the same tab. HR manages leave balances and approvals from the HR Workspace.",
  },
  {
    keywords: [
      "password",
      "reset password",
      "forgot password",
      "change password",
      "login password",
    ],
    answer:
      "To reset your password:\n1. On the sign-in page, click “Forgot password?”.\n2. Enter your registered email and submit.\n3. Check your email for a secure recovery link.\n4. Open the link, set a new password (at least 8 characters), and save.\n\nYou'll be signed out so you can sign in with the new password. If the link has expired, request a new one from the same page.",
  },
  {
    keywords: [
      "dashboard",
      "which dashboard",
      "my dashboard",
      "role dashboard",
      "switch dashboard",
    ],
    answer:
      "Your dashboard is assigned from your role and department, so it is one of the dashboards in the current build — for example Regular Staff, VLC Lead, Finance Lead/CFO, HR Lead, MEAL Lead, Executive Director, Executive Assistant, Regional Field Trainer, ICT & Marketing, Enrollment & Recruitment or Super Admin. After sign-in you are routed automatically, and the Super Admin can reassign a dashboard from User Management. Ask me about any dashboard and I will list the applications it currently has.",
  },
  {
    keywords: ["role", "roles", "permission", "access", "who can", "authority", "authorize"],
    answer:
      "EMIS uses role-based access. Each person has one account, and the Super Admin assigns the role, department and reporting relationships that decide which dashboard and records they can open. Permissions are enforced on the server — for example only an authorised financial approver can approve or reject a requisition, and nobody can approve their own request. The roles that exist are the ones configured in the current build; ask me about a specific role and I will explain what it can do. Role changes are made only by the Super Admin.",
  },
  {
    keywords: ["notification", "notify", "email notification", "in-app notification", "alert"],
    answer:
      "EMIS sends in-app notifications and email alerts for key events: requisition submitted, returned, forwarded, approved/rejected, invoice requested, invoice submitted, and invoice feedback. Each notification links back to the original requisition or invoice. Email failures do not erase saved business transactions.",
  },
  {
    keywords: ["report", "reporting", "submit report", "monthly report", "departmental report"],
    answer:
      "Reports are submitted through the Reporting hub on your dashboard. Choose the relevant form, fill in the period and details, attach supporting documents, and submit. Leads review submitted reports from their dashboards. Note: marking an ordinary departmental report “Reviewed” does not constitute financial approval — financial requisitions follow their own approval route.",
  },
  {
    keywords: ["hr", "human resources", "grievance", "contract", "payroll", "hr workspace"],
    answer:
      "The HR Lead Dashboard is the organisation-wide HR workspace: employee records, attendance review, leave requests and balances, HR forms, grievances, onboarding, performance, exit management, recruitment and training. The applications it currently has are listed on its launcher — ask me “what is in the HR dashboard” and I will list them. Staff raise HR forms and leave from their own dashboard, and grievances marked confidential are restricted to authorised HR users.",
  },
  {
    keywords: ["meal", "monitoring evaluation", "data collection", "meal lead"],
    answer:
      "The MEAL Lead Dashboard covers monitoring, evaluation, accountability and learning: results framework, indicators, data collection, beneficiaries, field monitoring, evaluations, accountability and lessons learned, plus reporting to the Executive Director. Its current applications are listed on the dashboard launcher — ask me “what is in the MEAL dashboard” for the exact list.",
  },
  {
    keywords: [
      "superadmin",
      "admin",
      "manage users",
      "invite user",
      "assign role",
      "system config",
    ],
    answer:
      "The Super Admin Dashboard is where the organisation is configured: user management, departments, roles and permissions, invitations, reporting relationships, workflows, audit, QR attendance locations, Jira integration, organisation settings and system maintenance. Its current applications are listed on the launcher. To invite a user, open Invitations, enter the email and role, and send the invite link.",
  },
  {
    keywords: ["document", "attachment", "upload file", "download attachment", "pdf"],
    answer:
      "Supporting documents (requisitions, invoices, reports, tasks) are uploaded and stored securely. Authorized reviewers can open and download attachments from the relevant record. If a download fails, it usually means the viewer isn't authorized for that record — check with your administrator or the record owner.",
  },
  {
    keywords: ["status", "requisition status", "workflow status", "track request"],
    answer:
      "A requisition moves through these stages: Submitted → Under CFO Review → (Returned for Correction) → CFO Reviewed → Forwarded to ED → Approved / Rejected / Returned by ED → Invoice Requested → Invoice Submitted → Invoice Received. Track the current status under “My Finance Requests” (VLC) or “Requisitions” (CFO). The reference never changes across stages.",
  },
  {
    keywords: ["vlc", "vlc lead", "vlc dashboard", "volunteer", "community lead"],
    answer:
      "The VLC Lead Dashboard is the home for the Virtual Learning Community lead: finance requests to the CFO, team tasks and task reports, leave requests, attendance, policies, and the programme workspace for programmes, work plans, activities, field reports, trainings, deliverables and performance. Its current applications are listed on the launcher — ask me “what is in the VLC dashboard” for the exact list.",
  },
  {
    keywords: ["sign in", "login", "log in", "sign out", "log out", "authentication"],
    answer:
      "Sign in at the Edunite2Serve sign-in page with your registered email and password. After authentication you're routed to your role's dashboard. To sign out, use the sign-out option in your dashboard navigation. The EMIS Assistant only appears inside the portal after you've signed in.",
  },
];
