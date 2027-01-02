import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from "react";
import { classifyVerificationLabel, toNFC, type VerificationLabel } from "../lib/safe";
import { translate, type Locale } from "../i18n";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger-quiet";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

export function Button({
  variant = "secondary",
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`af-btn af-btn-${variant} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="af-kbd">{children}</kbd>;
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

// Keep native focus and selection together, with one Tab stop per group.
function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  const group = event.currentTarget;
  const buttons = group.querySelectorAll<HTMLButtonElement>(":scope > button");
  const index = Array.from(buttons).findIndex((button) => button === event.target);
  if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;

  const radio = group.getAttribute("role") === "radiogroup";
  let next: number;
  if (event.key === "Home") next = 0;
  else if (event.key === "End") next = buttons.length - 1;
  else if (event.key === "ArrowRight" || (radio && event.key === "ArrowDown")) {
    next = (index + 1) % buttons.length;
  } else if (event.key === "ArrowLeft" || (radio && event.key === "ArrowUp")) {
    next = (index + buttons.length - 1) % buttons.length;
  } else return;

  event.preventDefault();
  buttons[next].focus();
  buttons[next].click();
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const cols = options.length;

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="af-seg-track"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      onKeyDown={moveFocus}
    >
      <div
        className="af-seg-thumb"
        aria-hidden="true"
        style={{
          width: `calc((100% - 4px) / ${cols})`,
          transform: `translateX(${activeIdx * 100}%)`,
        }}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.label}
            tabIndex={selected ? 0 : -1}
            className="af-seg-btn"
            onClick={() => onChange(option.value)}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface TabOption<T extends string> {
  value: T;
  label: string;
}

export interface UnderlineTabsProps<T extends string> {
  options: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  idPrefix: string;
}

export function UnderlineTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  idPrefix,
}: UnderlineTabsProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="af-tabs" onKeyDown={moveFocus}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${option.value}`}
            aria-controls={`${idPrefix}-panel-${option.value}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="af-tab"
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export interface StatusDotProps {
  label: VerificationLabel;
  text?: string;
}

export function StatusDot({ label, text }: StatusDotProps) {
  return (
    <span className={`af-status-dot af-dot-${label}`} data-verification-label={label}>
      {text ?? label}
    </span>
  );
}

export interface ClaimGuardProps {
  locale: Locale;
  rawLabel: unknown;
  text: string;
  /** "final" enforces strict FABRICATED redaction (§7.3); "audit" allows strikethrough log */
  surface: "final" | "audit";
  note?: string;
  onViewAudit?: () => void;
}

/**
 * Renders a claim while enforcing docs/design.md §7.3:
 * - Missing/unknown label -> warning banner (never coerced to VERIFIED_* or UNVERIFIED).
 * - FABRICATED on final surface -> original text is NEVER placed in the DOM.
 */
export function ClaimGuard({
  locale,
  rawLabel,
  text,
  surface,
  note,
  onViewAudit,
}: ClaimGuardProps) {
  const check = classifyVerificationLabel(rawLabel);

  if (check.status === "missing") {
    return (
      <div className="af-warn-box text-xs space-y-1" role="alert" data-claim-status="missing">
        <div className="font-semibold">{translate(locale, "verification.missingLabelBanner")}</div>
        <p className="m-0">{toNFC(text)}</p>
      </div>
    );
  }

  if (check.label === "FABRICATED" && surface === "final") {
    return (
      <div
        className="af-error-box text-xs flex flex-wrap items-center justify-between gap-2"
        role="alert"
        data-claim-status="fabricated-blocked"
      >
        <span className="font-semibold">
          {translate(locale, "verification.fabricatedLeakBanner")}
        </span>
        {onViewAudit ? (
          <Button variant="secondary" onClick={onViewAudit}>
            {translate(locale, "verification.viewAudit")}
          </Button>
        ) : null}
      </div>
    );
  }

  if (check.label === "UNVERIFIED" || check.label === "UNSUPPORTED") {
    return (
      <div className="af-warn-box text-xs space-y-1" data-claim-status={check.label}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusDot label={check.label} />
          <span className="af-muted">
            {translate(locale, `verification.labels.${check.label}`)}
          </span>
        </div>
        <p className="m-0">{toNFC(text)}</p>
        {note ? <p className="m-0 af-muted">{toNFC(note)}</p> : null}
      </div>
    );
  }

  return (
    <div
      className="af-surface p-3 text-xs space-y-1"
      data-claim-status={check.label}
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusDot label={check.label} />
        <span className="af-muted">
          {translate(locale, `verification.labels.${check.label}`)}
        </span>
      </div>
      <p
        className={`m-0 ${check.label === "FABRICATED" ? "line-through af-muted" : ""}`}
      >
        {toNFC(text)}
      </p>
      {note ? <p className="m-0 af-muted">{toNFC(note)}</p> : null}
    </div>
  );
}

export type ViewStateKind =
  | "loading"
  | "empty"
  | "error"
  | "offline"
  | "limit"
  | "running"
  | "cancelled"
  | "partial";

const ALERT_STATES = new Set<ViewStateKind>(["error", "offline", "limit"]);

export interface ViewStateProps {
  kind: ViewStateKind;
  locale: Locale;
  onAction: () => void;
  titleOverride?: string;
}

export function ViewState({ kind, locale, onAction, titleOverride }: ViewStateProps) {
  const role = ALERT_STATES.has(kind) ? "alert" : "status";
  const isError = ALERT_STATES.has(kind);
  return (
    <div
      role={role}
      data-view-state={kind}
      className={`${isError ? "af-error-box" : "af-surface p-3"} flex flex-wrap items-center justify-between gap-3 text-xs`}
    >
      <span className="font-medium">
        {titleOverride ?? translate(locale, `states.${kind}.title`)}
      </span>
      <Button variant="secondary" onClick={onAction}>
        {translate(locale, `states.${kind}.action`)}
      </Button>
    </div>
  );
}

export function DisclaimerBar({ locale }: { locale: Locale }) {
  return (
    <div className="af-disclaimer" role="note" data-testid="legal-disclaimer">
      <span lang="vi">{translate("vi", "app.disclaimer")}</span>
      {locale !== "vi" && <span>{translate(locale, "app.disclaimer")}</span>}
    </div>
  );
}

if (import.meta.vitest) {
  const { render, screen } = await import("@testing-library/react");

  it("keeps rejected text out of final output and strikes it out in the audit log", () => {
    const claim = { locale: "vi", rawLabel: "FABRICATED", text: "Nội dung đã loại" } as const;
    const { rerender } = render(<ClaimGuard {...claim} surface="final" />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(claim.text)).toBeNull();
    expect(screen.queryByText(claim.rawLabel)).toBeNull();
    rerender(<ClaimGuard {...claim} surface="audit" />);
    expect(screen.getByText(claim.text)).toHaveClass("line-through");
  });

  it("keeps the five status labels legible without relying on color", () => {
    const labels = ["VERIFIED_QUOTE", "VERIFIED_SOURCE", "UNVERIFIED", "UNSUPPORTED", "FABRICATED"] as const;
    render(<>{labels.map((label) => <StatusDot key={label} label={label} />)}</>);
    for (const label of labels) {
      expect(screen.getByText(label)).toHaveAttribute("data-verification-label", label);
    }
  });
}
