import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Download, Paperclip } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "../ui-primitives";
import { SignatureBlock } from "../signatures/DocumentSignature";
import { fmtDate, fmtDateTime, type FinanceRequisition } from "./FinanceShared";

function amount(req: FinanceRequisition) {
  return req.amount == null
    ? ""
    : [req.currency, Number(req.amount).toLocaleString()].filter(Boolean).join(" ");
}

export function RequestPreview({ req, onOpen }: { req: FinanceRequisition; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="block w-full rounded-xl border bg-card p-3 text-left hover:border-primary/50 [overflow-wrap:anywhere]"
    >
      <span className="flex flex-wrap items-start justify-between gap-2 font-bold">
        <span>{req.title}</span>
        <span className="text-primary">{amount(req)}</span>
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {[req.created_by_name, req.originating_department_name, fmtDate(req.created_at)]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span className="my-2 line-clamp-2 text-sm">{req.description}</span>
      <span className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={req.status} className="max-w-full !whitespace-normal !text-xs" />
        <span className="text-xs text-muted-foreground">{req.reference}</span>
      </span>
    </button>
  );
}

export function RequisitionReader({
  req,
  onClose,
  children,
}: {
  req: FinanceRequisition;
  onClose: () => void;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const comments = Array.isArray(req.comments) ? req.comments : [];
  const latest = comments.at(-1);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [req.id]);
  async function download(path: string, name: string) {
    setError("");
    setPending(path);
    try {
      const result = await supabase.storage
        .from("emis-attachments")
        .createSignedUrl(path, 300, { download: name });
      if (result.error || !result.data?.signedUrl) throw Error();
      const link = document.createElement("a");
      link.href = result.data.signedUrl;
      link.download = name;
      link.target = "_blank";
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setError("Could not download this file. Please try again.");
    } finally {
      setPending("");
    }
  }
  return (
    <article className="mx-auto w-full min-w-0 max-w-3xl space-y-3 pb-16 [overflow-wrap:anywhere]">
      <button
        onClick={onClose}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
      >
        <ArrowLeft className="size-4" />
        Back to requests
      </button>
      <div className="rounded-2xl border bg-card p-4 sm:p-6 space-y-4 shadow-sm">
        <header className="space-y-2">
          <h2
            tabIndex={-1}
            ref={heading}
            className="scroll-mt-36 text-xl font-bold focus:outline-none"
          >
            {req.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            {[req.created_by_name, req.originating_department_name, fmtDateTime(req.created_at)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {amount(req) && <strong className="text-lg text-primary">{amount(req)}</strong>}
            <StatusBadge status={req.status} className="max-w-full !whitespace-normal !text-xs" />
          </div>
        </header>
        <p className="whitespace-pre-wrap border-t pt-4 text-base leading-7">
          {req.description || "No message included."}
        </p>
        {req.supporting_docs?.map((doc, i) => (
          <div
            key={i}
            className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-1 text-sm"
          >
            <Paperclip className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">{doc.name || "Attachment"}</span>
            {doc.storagePath ? (
              <button
                type="button"
                title="Download"
                aria-label={"Download " + (doc.name || "attachment")}
                disabled={!!pending}
                onClick={() => void download(doc.storagePath, doc.name || "attachment")}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 text-primary"
              >
                <Download className="size-4" />
                <span className="hidden sm:inline">
                  {pending === doc.storagePath ? "Preparing…" : "Download"}
                </span>
              </button>
            ) : (
              <span className="text-xs">Unavailable</span>
            )}
          </div>
        ))}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {latest?.message &&
          ["message", "ed_message_cfo", "return", "invoice_feedback"].includes(latest.action) && (
            <div className="rounded-xl bg-muted/60 p-3 text-sm">
              <div className="flex flex-wrap justify-between gap-1 text-xs">
                <strong>{latest.author}</strong>
                <time>{fmtDateTime(latest.at)}</time>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{latest.message}</p>
            </div>
          )}
        {req.cfo_comments && (
          <div className="border-l-2 border-primary pl-3 text-sm whitespace-pre-wrap">
            <strong className="block">Finance review</strong>
            {req.cfo_comments}
          </div>
        )}
        {req.ed_feedback && (
          <div className="border-l-2 border-primary pl-3 text-sm whitespace-pre-wrap">
            <strong className="block">Executive decision · {req.ed_decision}</strong>
            {req.ed_feedback}
          </div>
        )}
        {req.signed_at && (
          <SignatureBlock
            record={{
              signature_image: req.signature_image,
              signature_name: req.signature_name,
              signature_title: req.signature_title,
              signature_provider: req.signature_provider,
              signature_reference: req.signature_reference,
              signed_at: req.signed_at,
            }}
          />
        )}
        <details className="text-sm">
          <summary className="cursor-pointer py-3 font-semibold text-primary">
            Request details
          </summary>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              ["Reference", req.reference],
              ["Priority", req.priority],
              ["Due", req.due_date && fmtDate(req.due_date)],
              ["Forwarded", req.forwarded_to_ed_at && fmtDateTime(req.forwarded_to_ed_at)],
              ["Decision", req.ed_decision],
              ["Decided", req.ed_decision_at && fmtDateTime(req.ed_decision_at)],
              ["Invoice", req.invoice_reference],
              ["Officer", req.responsible_officer],
            ].map(([k, v]) =>
              v ? (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </details>
        {comments.length > 0 && (
          <details>
            <summary className="cursor-pointer py-3 text-sm font-semibold text-primary">
              Activity ({comments.length})
            </summary>
            <ol className="divide-y">
              {comments
                .slice()
                .reverse()
                .map((c, i) => (
                  <li key={i} className="py-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-1 text-xs">
                      <strong>{c.author}</strong>
                      <time className="text-muted-foreground">{fmtDateTime(c.at)}</time>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap">
                      {c.message || String(c.action || "").replaceAll("_", " ")}
                    </p>
                  </li>
                ))}
            </ol>
          </details>
        )}
      </div>
      {children && (
        <div className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6 [&_button]:min-h-11 [&_button]:max-w-full [&_button]:whitespace-normal [&_svg]:shrink-0">
          {children}
        </div>
      )}
    </article>
  );
}
