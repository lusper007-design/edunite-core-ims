import React from "react";
import { ChevronRight, Inbox } from "lucide-react";

/**
 * Shared IMS UI primitives — one consistent professional design system
 * used across every module. Built on semantic tokens from src/styles.css.
 */

/* ------------------------------------------------------------------ */
/* Status classification — one consistent colour for every status     */
/* ------------------------------------------------------------------ */

export type StatusTone =
  "neutral" | "info" | "review" | "pending" | "positive" | "warning" | "danger" | "muted";

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-[color-mix(in_oklab,var(--brand-cyan)_15%,white)] text-[color-mix(in_oklab,var(--brand-cyan)_55%,black)]",
  review:
    "bg-[color-mix(in_oklab,var(--primary)_12%,white)] text-[color-mix(in_oklab,var(--primary)_60%,black)]",
  pending: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  positive: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  warning: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
  danger: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  muted: "bg-muted/60 text-muted-foreground/80",
};

/** Map any workflow status string to a consistent tone. */
export function statusTone(status: string): StatusTone {
  const s = status.toLowerCase();
  if (s.includes("reject")) return "danger";
  if (s.includes("return") || s.includes("correction")) return "warning";
  if (s.includes("approved") && (s.includes("executive") || s.includes("ed "))) return "positive";
  if (
    s.includes("approved") ||
    s.includes("completed") ||
    s.includes("paid") ||
    s.includes("reconciled")
  )
    return "positive";
  if (
    s.includes("awaiting") ||
    s.includes("pending") ||
    s.includes("due") ||
    s.includes("processing")
  )
    return "pending";
  if (s.includes("review") || s.includes("validat") || s.includes("submitted")) return "review";
  if (s.includes("draft") || s.includes("proposed")) return "info";
  if (s.includes("archived") || s.includes("cancelled") || s.includes("closed")) return "muted";
  if (s.includes("active") || s.includes("signed") || s.includes("verified")) return "positive";
  if (s.includes("expiring") || s.includes("expir")) return "warning";
  if (s.includes("confidential") || s.includes("investigation")) return "danger";
  return "neutral";
}

/* ------------------------------------------------------------------ */
/* StatusBadge                                                         */
/* ------------------------------------------------------------------ */

export function StatusBadge({ status, className = "" }: { status: string; className?: string }) {
  const tone = statusTone(status);
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[13px] font-semibold tracking-wide whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {status}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* StatCard — compact, consistent KPI cards                            */
/* ------------------------------------------------------------------ */

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: StatusTone;
}) {
  const toneText: Record<StatusTone, string> = {
    neutral: "text-foreground",
    info: "text-[color-mix(in_oklab,var(--brand-cyan)_60%,black)]",
    review: "text-[color-mix(in_oklab,var(--primary)_65%,black)]",
    pending: "text-amber-600",
    positive: "text-emerald-600",
    warning: "text-orange-600",
    danger: "text-red-600",
    muted: "text-muted-foreground",
  };
  return (
    <div
      data-tone={tone}
      className="emis-stat bg-card border border-border rounded-xl min-w-0 h-full p-3 sm:p-4 space-y-2"
    >
      <div className="flex flex-wrap-reverse items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted-foreground">{label}</span>
        {Icon && <Icon className={`size-9 rounded-lg bg-muted p-2 shrink-0 ${toneText[tone]}`} />}
      </div>
      <div
        className={`text-2xl sm:text-3xl tabular-nums break-words font-extrabold leading-tight text-foreground`}
      >
        {value}
      </div>
      {hint && <div className="text-[13px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* PageHeader — compact module header with title + description        */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  description,
  icon: Icon,
  actions,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
      <div className="space-y-1.5 min-w-0">
        <h1 className="text-[22px] sm:text-[28px] font-bold text-foreground flex items-center gap-2 sm:gap-2.5 tracking-tight">
          {Icon && <Icon className="size-10 rounded-xl bg-primary/10 p-2 text-primary shrink-0" />}
          <span className="break-words min-w-0">{title}</span>
        </h1>
        {description && (
          <p className="text-[14px] sm:text-[15px] text-muted-foreground max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">{actions}</div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SectionCard — consistent titled panel                              */
/* ------------------------------------------------------------------ */

export function SectionCard({
  title,
  description,
  icon: Icon,
  actions,
  children,
  className = "",
  bodyClassName = "",
  id,
}: {
  title?: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <div id={id} className={`bg-card border border-border rounded-xl overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border">
          <div className="space-y-1 min-w-0 w-full sm:w-auto">
            {title && (
              <h3 className="font-bold text-[18px] text-foreground flex items-center gap-2">
                {Icon && (
                  <Icon className="size-8 p-1.5 rounded-lg bg-primary/10 text-primary shrink-0" />
                )}
                <span className="break-words min-w-0">{title}</span>
              </h3>
            )}
            {description && (
              <p className="text-[14px] text-muted-foreground break-words">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto flex-wrap">
              {actions}
            </div>
          )}
        </div>
      )}
      <div className={`p-4 sm:p-5 ${bodyClassName}`}>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SubTabs — consistent in-module tab navigation                     */
/* ------------------------------------------------------------------ */

export interface SubTab {
  id: string;
  label: string;
  badge?: number | undefined;
}

export function SubTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: SubTab[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex border-b border-border overflow-x-auto max-w-full">
      <div className="flex gap-1">
        {tabs.map((t) => {
          const isActive = active === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(t.id)}
              className={`px-3 sm:px-4 py-3 text-[14px] sm:text-[15px] font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors flex items-center gap-1.5 ${
                isActive
                  ? "border-primary text-primary bg-primary/5 rounded-t-lg"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
              {t.badge !== undefined && t.badge > 0 && (
                <span
                  className={`text-[12px] px-1.5 py-0.5 rounded-full font-bold ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "bg-destructive text-destructive-foreground"
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* EmptyState                                                          */
/* ------------------------------------------------------------------ */

export function EmptyState({
  message = "No records to display.",
  hint,
}: {
  message?: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
        <Inbox className="w-6 h-6 text-muted-foreground" />
      </div>
      <p className="text-[16px] font-medium text-foreground">{message}</p>
      {hint && <p className="text-[14px] text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Field — labelled form field wrapper                                */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  required,
  hint,
  children,
  className = "",
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label className="ims-field-label text-[15px] flex items-center gap-1">
        <span className="ims-field-label-text">{label}</span>
        {required && <span className="text-destructive">*</span>}
      </label>
      {children}
      {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Button helpers                                                      */
/* ------------------------------------------------------------------ */

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  size?: "sm" | "md" | "lg" | string;
}

export function PrimaryButton(props: ButtonProps) {
  const { children, className = "", icon, size, ...rest } = props;
  const sizeClass =
    size === "sm"
      ? "px-2.5 py-1 text-xs"
      : size === "lg"
        ? "px-5 py-3 text-base"
        : "px-4 py-2.5 text-[15px]";
  return (
    <button
      className={`rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 max-w-full min-h-11 sm:min-h-0 text-center [&>svg]:shrink-0 ${sizeClass} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function SecondaryButton(props: ButtonProps) {
  const { children, className = "", icon, size, ...rest } = props;
  const sizeClass =
    size === "sm"
      ? "px-2.5 py-1 text-xs"
      : size === "lg"
        ? "px-5 py-3 text-base"
        : "px-3.5 py-2 text-[15px]";
  return (
    <button
      className={`rounded-lg border border-border bg-card text-foreground font-semibold hover:bg-muted transition-colors flex items-center justify-center gap-1.5 max-w-full min-h-11 sm:min-h-0 text-center [&>svg]:shrink-0 ${sizeClass} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Breadcrumb-ish reference chip                                       */
/* ------------------------------------------------------------------ */

export function RefChip({ children }: { children: React.ReactNode }) {
  return <span className="font-mono font-bold text-primary text-[14px]">{children}</span>;
}

/* ------------------------------------------------------------------ */
/* InfoCallout — subtle note box                                      */
/* ------------------------------------------------------------------ */

export function InfoCallout({
  tone = "info",
  icon: Icon,
  children,
}: {
  tone?: StatusTone;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  const bg: Record<StatusTone, string> = {
    neutral: "bg-muted/40 border-border",
    info: "bg-[color-mix(in_oklab,var(--brand-cyan)_8%,white)] border-[color-mix(in_oklab,var(--brand-cyan)_30%,white)] dark:bg-sky-950 dark:border-sky-800",
    review: "bg-primary/5 border-primary/20",
    pending: "bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-800",
    positive: "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800",
    warning: "bg-orange-50 border-orange-200 dark:bg-orange-950/30 dark:border-orange-800",
    danger: "bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-800",
    muted: "bg-muted/30 border-border",
  };
  const text: Record<StatusTone, string> = {
    neutral: "text-foreground",
    info: "text-foreground",
    review: "text-foreground",
    pending: "text-amber-800 dark:text-amber-200",
    positive: "text-emerald-800 dark:text-emerald-200",
    warning: "text-orange-800 dark:text-orange-200",
    danger: "text-red-800 dark:text-red-200",
    muted: "text-muted-foreground",
  };
  return (
    <div
      className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-[15px] ${bg[tone]} ${text[tone]}`}
    >
      {Icon && <Icon className="w-5 h-5 shrink-0 mt-0.5" />}
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ProgressSteps — simple horizontal stage indicator                   */
/* ------------------------------------------------------------------ */

export function ProgressSteps({ steps, currentIndex }: { steps: string[]; currentIndex: number }) {
  return (
    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
      {steps.map((step, i) => {
        const done = i < currentIndex;
        const active = i === currentIndex;
        return (
          <React.Fragment key={step}>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[13px] font-bold ${
                  done
                    ? "bg-emerald-600 text-white"
                    : active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span
                className={`text-[14px] font-medium whitespace-nowrap ${
                  active ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {step}
              </span>
            </div>
            {i < steps.length - 1 && (
              <span className={`h-px w-6 shrink-0 ${done ? "bg-emerald-400" : "bg-border"}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export { ChevronRight };
