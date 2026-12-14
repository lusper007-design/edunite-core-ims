/**
 * In-document electronic signatures for documents routed to the Executive.
 *
 * The signature is captured on the document itself — never in a separate
 * signing step — and is stored on the record, so it stays with the document as
 * it moves on to Finance, the requesting department or the archive.
 *
 * Only an approval is signed. A rejected or returned document never carries a
 * signature. Signatures are captured in EMIS by default; the same surface
 * records a DocuSign envelope reference when that provider is configured.
 */
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Loader2, PenLine, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SignaturePad } from "../staff/SignaturePad";
import { PrimaryButton } from "../ui-primitives";

export type SignableType = "executive_report" | "finance_requisition";

/** The signature fields carried on the signed record itself. */
export interface SignatureRecord {
  signature_image?: string | null;
  signature_name?: string | null;
  signature_title?: string | null;
  signature_provider?: string | null;
  signature_reference?: string | null;
  signed_at?: string | null;
}

/** Narrows the record so the signed fields are known to be present. */
export function isSigned(
  record: SignatureRecord | null | undefined,
): record is SignatureRecord & { signature_image: string; signed_at: string } {
  return Boolean(record?.signed_at && record.signature_image);
}

function fmtSignedAt(value: string | null | undefined): string {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return value;
  }
}

function providerLabel(provider: string | null | undefined): string {
  return provider === "docusign" ? "DocuSign" : "EMIS";
}

/**
 * Binds the signature to the document content. Returns null when the browser
 * cannot compute a digest, so signing still works on older clients.
 */
export async function documentFingerprint(
  parts: Array<string | null | undefined>,
): Promise<string | null> {
  const text = parts.filter((part) => Boolean(part && part.trim())).join("\n");
  if (!text) return null;
  try {
    const bytes = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

/** Draft state for a signature that has not been submitted yet. */
export function useSignatureDraft() {
  const [image, setImage] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const reset = useCallback(() => {
    setImage(null);
    setName("");
    setTitle("");
  }, []);
  return { image, setImage, name, setName, title, setTitle, reset, ready: Boolean(image) };
}

/**
 * Capture surface. Rendered inside the document, next to the approval action,
 * so the Executive signs the document they are approving.
 */
export function SignatureFields({
  image,
  onImage,
  name,
  onName,
  title,
  onTitle,
  disabled,
  note,
}: {
  image: string | null;
  onImage: (value: string | null) => void;
  name: string;
  onName: (value: string) => void;
  title: string;
  onTitle: (value: string) => void;
  disabled?: boolean;
  note?: string;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <PenLine className="size-4 text-primary" />
        Sign this document
      </div>
      <p className="text-xs text-muted-foreground">
        {note ?? "Your signature is stored on the document and travels with it."}
      </p>
      <SignaturePad value={image} onChange={onImage} disabled={Boolean(disabled)} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs font-semibold text-muted-foreground">
          Full name
          <input
            className="mt-1 w-full rounded-lg border border-input bg-background p-2 text-sm text-foreground"
            value={name}
            onChange={(event) => onName(event.target.value)}
            disabled={disabled}
            placeholder="Signer name"
            maxLength={120}
          />
        </label>
        <label className="text-xs font-semibold text-muted-foreground">
          Title
          <input
            className="mt-1 w-full rounded-lg border border-input bg-background p-2 text-sm text-foreground"
            value={title}
            onChange={(event) => onTitle(event.target.value)}
            disabled={disabled}
            placeholder="Signer title"
            maxLength={120}
          />
        </label>
      </div>
    </div>
  );
}

/**
 * Read-only signature that stays on the document wherever it is opened.
 * Renders nothing for an unsigned document unless `showUnsigned` is set.
 */
export function SignatureBlock({
  record,
  showUnsigned = false,
  className = "",
}: {
  record: SignatureRecord | null | undefined;
  showUnsigned?: boolean;
  className?: string;
}) {
  if (!record || !isSigned(record)) {
    if (!showUnsigned) return null;
    return (
      <p className={`text-xs text-muted-foreground ${className}`}>Not signed.</p>
    );
  }
  return (
    <div
      className={`rounded-xl border border-border bg-card p-3 ${className}`}
      aria-label="Document signature"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <BadgeCheck className="size-4" />
        Electronically signed
      </div>
      <img
        src={record.signature_image ?? ""}
        alt={`Signature of ${record.signature_name ?? "the approver"}`}
        className="mt-2 h-16 w-auto max-w-full object-contain dark:invert"
      />
      <p className="mt-1 text-sm font-semibold text-foreground">
        {record.signature_name}
        {record.signature_title ? (
          <span className="font-normal text-muted-foreground"> · {record.signature_title}</span>
        ) : null}
      </p>
      <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5" />
        {providerLabel(record.signature_provider)} · {fmtSignedAt(record.signed_at)}
      </p>
    </div>
  );
}

export type SignResult = { ok: true } | { ok: false; error: string };

/** Sign a document on the server. The record keeps the signature afterwards. */
export async function signDocument(input: {
  type: SignableType;
  id: string;
  image: string;
  name?: string | undefined;
  title?: string | undefined;
  hash?: string | null | undefined;
  decision?: string | undefined;
}): Promise<SignResult> {
  if (!input.image) return { ok: false, error: "Draw or type your signature first." };

  const args: {
    p_type: string;
    p_id: string;
    p_image: string;
    p_name?: string;
    p_title?: string;
    p_hash?: string;
    p_decision?: string;
  } = { p_type: input.type, p_id: input.id, p_image: input.image };
  if (input.name?.trim()) args.p_name = input.name.trim();
  if (input.title?.trim()) args.p_title = input.title.trim();
  if (input.hash) args.p_hash = input.hash;
  if (input.decision) args.p_decision = input.decision;

  const { data, error } = await supabase.rpc("emis_sign_document", args);
  if (error) return { ok: false, error: error.message };
  const result = (data ?? {}) as { signed?: boolean };
  if (!result.signed) return { ok: false, error: "The signature was not recorded." };
  return { ok: true };
}

/**
 * Standalone signing action for a document that is already awaiting a
 * signature (for example a requisition opened again after a reload).
 */
export function SignatureAction({
  type,
  id,
  hashParts,
  decision,
  label = "Sign document",
  onSigned,
}: {
  type: SignableType;
  id: string;
  hashParts: Array<string | null | undefined>;
  decision?: string;
  label?: string;
  onSigned?: (() => void) | undefined;
}) {
  const draft = useSignatureDraft();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const hash = await documentFingerprint(hashParts);
      const result = await signDocument({
        type,
        id,
        image: draft.image ?? "",
        name: draft.name,
        title: draft.title,
        hash,
        decision,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      draft.reset();
      onSigned?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <SignatureFields
        image={draft.image}
        onImage={draft.setImage}
        name={draft.name}
        onName={draft.setName}
        title={draft.title}
        onTitle={draft.setTitle}
        disabled={busy}
      />
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <PrimaryButton onClick={submit} disabled={busy || !draft.ready} className="w-full">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <PenLine className="size-4" />}
        {busy ? "Signing…" : label}
      </PrimaryButton>
    </div>
  );
}
