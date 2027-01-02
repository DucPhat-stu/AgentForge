/// <reference types="vitest/importMeta" />
import { useEffect, useState } from "react";
import {
  Button,
  ClaimGuard,
  DisclaimerBar,
  Kbd,
  SegmentedControl,
  StatusDot,
  UnderlineTabs,
  ViewState,
  type ViewStateKind,
} from "./components/primitives";
import { SeasonalCanvas, type SeasonTheme } from "./components/SeasonalCanvas";
import { syncDocumentLang, translate, type Locale } from "./i18n";
import { summarizeClaims, toNFC, VERIFICATION_LABELS } from "./lib/safe";

type DemoTab = "overview" | "verification" | "states";
type Effort = "low" | "medium" | "high";
type RunSim = "idle" | "active" | "unknown";

const VIEW_STATES: readonly ViewStateKind[] = [
  "loading",
  "empty",
  "error",
  "offline",
  "limit",
  "running",
  "cancelled",
  "partial",
];

const SAMPLE_CLAIMS = [
  { id: "c1", label: "VERIFIED_QUOTE", text: "“Personal data shall be processed lawfully, fairly and in a transparent manner.”" },
  { id: "c2", label: "VERIFIED_SOURCE", text: "Nguyên tắc minh bạch và đúng mục đích trong tài liệu nội bộ đã nạp." },
  { id: "c3", label: "UNVERIFIED", text: "Chưa xác minh hiệu lực sửa đổi sau 2026-01-01.", note: "Rule L-02" },
  { id: "c4", label: "UNSUPPORTED", text: "Thời hạn phản hồi yêu cầu rút xuống 48 giờ (nguồn ghi 1 tháng)." },
  { id: "c5", label: null, text: "Nhận định mẫu bị thiếu nhãn xác minh từ dữ liệu." },
] as const;

const seasons = ["spring", "summer", "autumn", "winter", "dark"] as const;
const tabs = ["overview", "verification", "states"] as const;

const preview = {
  vi: {
    title: "Thư viện giao diện", buttons: "Nút thao tác", labels: "Nhãn xác minh", sample: "Dữ liệu minh họa",
    run: "Giả lập lần chạy", effort: "Độ sâu nghiên cứu",
    selected: "Đã thử", plan: "Xem kế hoạch", dark: "Nền tĩnh khi đọc tối",
    depth: ["Thấp", "Vừa", "Cao"], state: ["Rảnh", "Đang chạy", "Chưa rõ"],
  },
  en: {
    title: "Interface library", buttons: "Actions", labels: "Verification labels", sample: "Sample data",
    run: "Simulate run", effort: "Research depth",
    selected: "Previewed", plan: "View plan", dark: "Static background in Dark Reading",
    depth: ["Low", "Medium", "High"], state: ["Idle", "Running", "Unknown"],
  },
};

function SeasonIcon({ season }: { season: SeasonTheme }) {
  const paths = {
    spring: "M12 7C6 -1 4 9 7 10C-2 10 2 19 8 15C4 23 15 24 13 17C19 24 24 14 17 13C26 8 17 3 14 9C18 2 9 0 12 7Z M13 12a1.5 1.5 0 1 0 -3 0a1.5 1.5 0 1 0 3 0",
    summer: "M17 12a5 5 0 1 0 -10 0a5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
    autumn: "M5 18C-1 4 15 7 20 3C21 17 15 22 5 18ZM3 21L15 10",
    winter: "M12 2v20M3 7l18 10M3 17L21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4M18 19l-1-4 4-2M3 13l4 2-1 4M18 5l-1 4 4 2",
    dark: "M20.8 14A9 9 0 0 1 10 3.2A9 9 0 1 0 20.8 14Z",
  };
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[season]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// A static landscape. All tinted layers follow the active palette, even with motion off.
function Landscape() {
  return (
    <svg className="af-landscape" viewBox="0 0 520 192" aria-hidden="true">
      <defs>
        <path id="pine" d="M0 0l-4 14 2-1-6 12 4-1-8 14 11-3v8h2v-8l11 3-8-14 4 1-6-12 2 1Z" />
        <g id="bloom">
          {[0, 72, 144, 216, 288].map((angle) => (
            <path key={angle} transform={`rotate(${angle})`} d="M0 0Q-8-10-2-11L0-10L2-11Q8-10 0 0" />
          ))}
          <circle r="2" fill="var(--af-bg)" />
        </g>
      </defs>
      <circle cx="288" cy="74" r="42" fill="var(--af-season-chip)" opacity=".52" />
      <path fill="currentColor" opacity=".13" d="M0 135L80 114 110 116 192 67 208 71 229 57 270 88 281 87 335 111 434 61 520 116V155H0Z" />
      <path fill="currentColor" opacity=".2" d="M34 149L135 112 166 116 192 104 221 111 239 105 275 124 348 90 361 92 421 55 457 80 474 75 520 87V151Z" />
      <path fill="currentColor" opacity=".28" d="M0 167V95Q54 88 138 127T267 147L201 153H63L159 165ZM520 90Q462 79 385 116T276 143L380 156 338 164H520Z" />
      <path d="M112 157h144m17 0h39m-90 5h102m-185 7h104m42 4h69m-185 4h57m32 4h42" stroke="currentColor" strokeLinecap="round" opacity=".4" />
      <path d="M163 47q6-3 11 3 2-6 9-7m-41 17q4-2 8 2 1-5 7-6m35-22q4-1 6 2 1-4 5-5" stroke="currentColor" strokeWidth="1.4" fill="none" />
      <g fill="currentColor" opacity=".68">
        <path d="M520 116Q431 108 385 143L349 150 420 158 369 170 520 195Z" />
        {Array.from({ length: 20 }, (_, i) => (
          <use key={i} href="#pine" transform={`translate(${380 + i * 7} ${143 - 1.45 * i}) scale(${.35 + (i % 3) * .12 + i / 32}) translate(0 -40)`} />
        ))}
      </g>
      <g stroke="currentColor" strokeLinecap="round" fill="none">
        <path strokeWidth="5" d="M520 6Q483 19 457 47L410 55 371 78" />
        <path strokeWidth="2" d="M489 22L446 27 418 17 384 23M455 47L404 36 367 45 352 42M430 52L414 79 389 94M470 38L468 64 439 82" />
      </g>
      <g fill="var(--af-season-chip)">
        {[[388,21],[411,19],[433,25],[362,43],[382,41],[402,34],[413,54],[394,62],[374,77],[414,80],[438,81],[467,61],[456,39],[480,24],[501,13]].map(([x,y], i) => (
          <use key={x} href="#bloom" opacity={.6 + (i % 4) * .12}
            transform={`translate(${x} ${y}) rotate(${i * 39}) scale(${.45 + (i % 3) * .22})`} />
        ))}
      </g>
    </svg>
  );
}

export function App() {
  const [theme, setTheme] = useState<SeasonTheme>("spring");
  const [locale, setLocale] = useState<Locale>("vi");
  const [motionEnabled, setMotionEnabled] = useState(false); // Default OFF (§2.4)
  const [motionActive, setMotionActive] = useState(false);
  const [runSim, setRunSim] = useState<RunSim>("idle");
  const [effort, setEffort] = useState<Effort>("medium");
  const [tab, setTab] = useState<DemoTab>("overview");
  const [lastAction, setLastAction] = useState<string>("");

  useEffect(() => {
    syncDocumentLang(locale);
  }, [locale]);

  const copy = preview[locale];
  const t = (key: string) => translate(locale, key);
  const isRunActive = runSim === "unknown" ? null : runSim === "active";
  const summary = summarizeClaims(SAMPLE_CLAIMS.map((c) => c.label));
  const pauseReason = theme === "dark" ? copy.dark
    : runSim === "active" ? t("motion.pausedRunActive")
    : runSim === "unknown" ? t("motion.pausedUnknown")
    : t("motion.pausedReduced");

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (tab === "overview" && (event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        setLastAction("buttons.primary");
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [tab]);

  return (
    <div className="af-shell" data-theme={theme} data-motion-active={motionActive}>
      <SeasonalCanvas
        theme={theme}
        enabled={motionEnabled}
        isRunActive={isRunActive}
        onActiveChange={setMotionActive}
      />
      <div className="af-content">
        <header className="af-header">
          <div className="af-wrap flex flex-wrap items-center justify-between gap-3">
            <div className="af-brand af-display">
              <svg width="33" height="34" viewBox="0 0 34 34" aria-hidden="true" fill="currentColor">
                <path d="M1 8l14.8 6v17L1 24.5zm32 0-14.8 6v17L33 24.5zM5 5l12 5 12-5-12-4.8Z" />
                <path d="M5 15l7 3m-7 2 7 3m17-8-7 3m7 2-7 3" stroke="var(--af-bg)" strokeWidth="1.5" />
              </svg>
              <span>{t("app.title")}</span>
            </div>
            <div className="af-tools">
              <Button variant="ghost" role="switch" aria-checked={motionEnabled}
                aria-describedby={motionEnabled && !motionActive ? "motion-note" : undefined}
                onClick={() => setMotionEnabled((v) => !v)}>
                {t("motion.label")}
                <span className="af-switch" aria-hidden="true" />
              </Button>
              <SegmentedControl<Locale>
                ariaLabel={t("lang.label")}
                options={[{ value: "vi", label: "VI" }, { value: "en", label: "EN" }]}
                value={locale}
                onChange={setLocale}
              />
            </div>
          </div>
        </header>

        <main className="af-wrap">
          <div className="af-hero">
            <Landscape />
            <h1 className="af-display">{copy.title}</h1>
            <div className="af-seasons">
              <SegmentedControl<SeasonTheme>
                ariaLabel={t("theme.label")}
                options={seasons.map((value) => ({
                  value, label: t(`theme.${value}`), icon: <SeasonIcon season={value} />,
                }))}
                value={theme}
                onChange={setTheme}
              />
            </div>
            <div role="status" id="motion-note" className="af-muted">
              {motionEnabled && !motionActive && pauseReason}
            </div>
          </div>

          <UnderlineTabs<DemoTab>
            idPrefix="preview"
            ariaLabel={copy.title}
            options={tabs.map((value) => ({ value, label: t(`tabs.${value}`) }))}
            value={tab}
            onChange={(value) => { setTab(value); setLastAction(""); }}
          />

          <section role="tabpanel" id="preview-panel-overview" aria-labelledby="preview-tab-overview"
            className="af-overview af-view-enter" hidden={tab !== "overview"}>
            <div className="af-surface af-card">
              <h2>{copy.buttons}</h2>
              <div className="flex flex-wrap items-center gap-2 mb-[22px]">
                <Button variant="primary" aria-keyshortcuts="Control+Enter Meta+Enter"
                  onClick={() => setLastAction("buttons.primary")}>
                  {t("buttons.primary")} <Kbd>⌘↵</Kbd>
                </Button>
                <Button onClick={() => setLastAction("buttons.secondary")}>{t("buttons.secondary")}</Button>
                <Button variant="ghost" onClick={() => setLastAction("buttons.ghost")}>{copy.plan}</Button>
                <Button variant="danger-quiet" onClick={() => setLastAction("buttons.dangerQuiet")}>
                  {t("buttons.dangerQuiet")}
                </Button>
                <Button disabled>{t("buttons.disabled")}</Button>
              </div>
              <div className="af-option">
                <span>{copy.effort}</span>
                <SegmentedControl<Effort>
                  ariaLabel={copy.effort}
                  options={(["low", "medium", "high"] as const).map((value, i) => ({ value, label: copy.depth[i] }))}
                  value={effort}
                  onChange={setEffort}
                />
              </div>
              <div className="af-option">
                <span>{copy.run}</span>
                <SegmentedControl<RunSim>
                  ariaLabel={copy.run}
                  options={(["idle", "active", "unknown"] as const).map((value, i) => ({ value, label: copy.state[i] }))}
                  value={runSim}
                  onChange={setRunSim}
                />
              </div>
              <div className="af-type-sample">
                <span aria-hidden="true" className="af-display">Aa</span>
                <div>
                  <p className="af-display" lang="vi">{toNFC(t("typography.sampleTitle"))}</p>
                  <p className="af-muted">{t("typography.sampleBody")}</p>
                </div>
              </div>
            </div>
            <aside className="af-surface af-card">
              <h2>{copy.labels}</h2>
              <ul className="af-legend">
                {VERIFICATION_LABELS.map((label) => (
                  <li key={label}>
                    <StatusDot label={label} />
                    <span className="af-muted">{t(`verification.labels.${label}`)}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </section>

          <section role="tabpanel" id="preview-panel-verification" aria-labelledby="preview-tab-verification"
            className="af-view-enter space-y-3" tabIndex={0} hidden={tab !== "verification"}>
            <div className="af-surface af-card">
              <h2>{t("verification.sectionTitle")}</h2>
              <div className="flex flex-wrap gap-4">
                {VERIFICATION_LABELS.map((label) => <StatusDot key={label} label={label} />)}
              </div>
              <div className="af-muted af-mono mt-4">
                {copy.sample} · {t("verification.missingCount")} {summary.missingCount} · {t("verification.coverage")} {summary.verifiedCount}/{summary.total}
              </div>
            </div>
            {SAMPLE_CLAIMS.map((claim) => (
              <ClaimGuard key={claim.id} locale={locale} rawLabel={claim.label} text={claim.text}
                note={"note" in claim ? claim.note : undefined} surface="final" />
            ))}
          </section>

          <section role="tabpanel" id="preview-panel-states" aria-labelledby="preview-tab-states"
            className="af-view-enter space-y-3" hidden={tab !== "states"}>
            {VIEW_STATES.map((kind) => (
              <ViewState key={kind} kind={kind} locale={locale} onAction={() => setLastAction(`states.${kind}.action`)} />
            ))}
          </section>
          <div className="af-feedback af-muted" role="status">
            {lastAction && `${copy.selected} “${lastAction === "buttons.ghost" ? copy.plan : t(lastAction)}”`}
          </div>
          <DisclaimerBar locale={locale} />
        </main>
      </div>
    </div>
  );
}

if (import.meta.vitest) {
  const { fireEvent, render, screen, within } = await import("@testing-library/react");

  it("starts static in spring and switches palettes without starting the canvas", () => {
    const { container } = render(<App />);
    const shell = container.firstElementChild;
    expect(shell).toHaveAttribute("data-theme", "spring");
    expect(screen.getByRole("switch")).not.toBeChecked();
    for (const season of [...seasons, "spring"]) {
      const radio = screen.getByRole("radio", { name: translate("vi", `theme.${season}`) });
      fireEvent.click(radio);
      expect(radio).toBeChecked();
      expect(shell).toHaveAttribute("data-theme", season);
      expect(container.querySelector("canvas")).toBeNull();
    }
    fireEvent.click(screen.getByRole("radio", { name: "EN" }));
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("note")).toHaveTextContent("Hỗ trợ nghiên cứu, không phải tư vấn pháp lý.");
  });

  it("moves the keyboard focus and the selected thumb together", () => {
    render(<App />);
    const group = screen.getByRole("radiogroup", { name: "Mùa & Chế độ đọc" });
    const [spring, summer, , , dark] = within(group).getAllByRole("radio");
    spring.focus();
    for (const [key, next] of [
      ["ArrowRight", summer], ["End", dark], ["ArrowDown", spring],
      ["ArrowLeft", dark], ["Home", spring],
    ] as const) {
      fireEvent.keyDown(document.activeElement!, { key });
      expect(next).toHaveFocus();
      expect(next).toBeChecked();
      expect(Array.from(group.querySelectorAll('[tabindex="0"]'))).toEqual([next]);
    }
  });

  it("links the visible panel to the focused tab and skips disabled actions", () => {
    render(<App />);
    const [first, second, last] = screen.getAllByRole("tab");
    const disabled = screen.getByRole("button", { name: "Đã khóa" });
    first.focus();
    disabled.focus();
    expect(first).toHaveFocus();
    for (const [key, next] of [
      ["ArrowLeft", last], ["Home", first], ["ArrowRight", second],
    ] as const) {
      fireEvent.keyDown(document.activeElement!, { key });
      expect(next).toHaveFocus();
      expect(next).toHaveAttribute("aria-selected", "true");
      expect(next).toHaveAttribute("aria-controls", screen.getByRole("tabpanel").id);
    }
  });
}
