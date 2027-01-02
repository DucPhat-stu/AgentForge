/// <reference types="vitest/importMeta" />
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, liveClient, rememberToken, savedToken,
  type CreateRun, type Decision, type Health, type Mode, type Run } from "./api/client";
import { mockAdapter, readHistory, updateHistory, writeHistory } from "./api/mockAdapter";
import { Composer, Icon, Inspector, RunDetail, RunHistory } from "./components/Workspace";
import "./styles/workspace.css";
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

function Brand({ locale }: { locale: Locale }) {
  return <div className="af-brand af-display">
    <svg width="33" height="34" viewBox="0 0 34 34" aria-hidden="true" fill="currentColor">
      <path d="M1 8l14.8 6v17L1 24.5zm32 0-14.8 6v17L33 24.5zM5 5l12 5 12-5-12-4.8Z" />
      <path d="M5 15l7 3m-7 2 7 3m17-8-7 3m7 2-7 3" stroke="var(--af-bg)" strokeWidth="1.5" />
    </svg>
    <span>{translate(locale, "app.title")}</span>
  </div>;
}

function ComponentPreview() {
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
            <a href="/" aria-label={t("workspace.back")}><Brand locale={locale} /></a>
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

type Side = "left" | "right";
type LightTheme = Exclude<SeasonTheme, "dark">;
const emptyDraft: Required<CreateRun> = { prompt: "", domain: "generic", effort: "medium" };
const breakpoint = "(max-width: 1023px)";
type Translator = (key: string) => string;

function getLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem("af.panels") ?? "{}");
    return { left: saved.left !== false, right: saved.right !== false };
  } catch { return { left: true, right: true }; }
}

function usePanels() {
  const [layout, setLayout] = useState(getLayout);
  const [small, setSmall] = useState(() => window.matchMedia?.(breakpoint).matches ?? false);
  const [sheet, setSheet] = useState<Side>();
  useEffect(() => {
    const query = window.matchMedia?.(breakpoint);
    if (!query) return;
    function resize(event: MediaQueryListEvent) { setSmall(event.matches); setSheet(undefined); }
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    try { localStorage.setItem("af.panels", JSON.stringify(layout)); }
    catch { /* Keep the in-memory layout. */ }
  }, [layout]);
  const toggle = useCallback((side: Side) => {
    if (small) setSheet((old) => old === side ? undefined : side);
    else setLayout((old) => ({ ...old, [side]: !old[side] }));
  }, [small]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey
        || !(e.target instanceof HTMLElement) || e.target.isContentEditable
        || e.target.closest("input,textarea,select,.ws-connection")) return;
      if (e.key === "[" || e.key === "]") {
        e.preventDefault();
        toggle(e.key === "[" ? "left" : "right");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [toggle]);
  return { small, toggle, close: () => setSheet(undefined),
    visible: (side: Side) => small ? sheet === side : layout[side] };
}

function Modal({ label, className, close, children }: {
  label: string; className: string; close(): void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={label} className={className}
    onCancel={(e) => { e.preventDefault(); close(); }}
    onClick={(e) => {
      if (e.target !== e.currentTarget) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) close();
    }}>{children}</dialog>;
}

function Panel({ side, panels, t, children }: {
  side: Side; panels: ReturnType<typeof usePanels>; t: Translator; children: ReactNode;
}) {
  const label = t(side === "left" ? "sidebar" : "inspect");
  if (panels.small) return panels.visible(side) ?
    <Modal className={"ws-sheet ws-" + side} close={panels.close} label={label}>
      <Button variant="ghost" aria-label={t("close")} className="ws-close" onClick={panels.close}>
        <Icon name="close" />
      </Button>
      {children}
    </Modal> : null;
  return <aside className={"ws-" + side} aria-label={label} hidden={!panels.visible(side)}>{children}</aside>;
}

function Connection({ t, configured, close, save, health, checking, denied }: {
  t: Translator; configured: boolean; close(): void; save(value: string, persist: boolean): void;
  health?: Health; checking: boolean; denied: boolean;
}) {
  return <Modal label={t("setup")} className="ws-connection af-surface" close={close}>
    <div className="ws-line">
      <h2>{t("setup")}</h2>
      <Button variant="ghost" aria-label={t("close")} onClick={close}><Icon name="close" /></Button>
    </div>
    <p>{checking ? t("loading") : health ? t("ok") + " · v" + health.version : t("offline")} · {window.location.hostname}</p>
    <p role={denied ? "alert" : "status"}>{t(denied ? "err401" : configured ? "configured" : "needsToken")}</p>
    <form autoComplete="off" onSubmit={(e) => {
      e.preventDefault();
      const values = new FormData(e.currentTarget);
      const value = String(values.get("local-token") ?? "").trim();
      if (value) save(value, values.has("remember"));
    }}>
      <label>{t("access")}
        <input name="local-token" type="password" required pattern=".*\S.*" autoComplete="off" spellCheck={false} />
      </label>
      <label><input name="remember" type="checkbox" defaultChecked={!!savedToken()} /> {t("remember")}</label>
      <p>{t("privacy")}</p>
      <div className="ws-line">
        {configured && <Button variant="danger-quiet" onClick={() => save("", false)}>{t("forget")}</Button>}
        <Button variant="primary" type="submit">{t("save")}</Button>
      </div>
    </form>
  </Modal>;
}

function TopBar({ t, locale, language, panels, mode, switchMode, busy, health, checking, connect,
  run, season, setSeason, dark, toggleDark, motion, toggleMotion, paused }: {
  t: Translator; locale: Locale; language(): void; panels: ReturnType<typeof usePanels>;
  mode: Mode; switchMode(next: Mode): void; busy: boolean; health?: Health; checking: boolean; connect(): void;
  run?: Run; season: LightTheme; setSeason(next: LightTheme): void; dark: boolean; toggleDark(): void;
  motion: boolean; toggleMotion(): void; paused: boolean;
}) {
  const label = (key: string) => translate(locale, key);
  const model = run?.steps.find((step) => step.model)?.model;
  function panelButton(side: Side) {
    const name = t(side === "left" ? "toggleLeft" : "toggleRight");
    const shortcut = side === "left" ? "[" : "]";
    return <Button variant="ghost" className={"ws-toggle-" + side} aria-label={name} title={name + "  " + shortcut}
      aria-expanded={panels.visible(side)} aria-keyshortcuts={shortcut} onClick={() => panels.toggle(side)}>
      <Icon name={side} size={19} />
    </Button>;
  }
  const state = checking ? "loading" : health ? "ok" : "offline";
  return <header className="ws-top">
    {panelButton("left")}
    <Brand locale={locale} />
    <div className="ws-source">
      <SegmentedControl<Mode> ariaLabel={t("mode")} value={mode}
        options={[{ value: "mock", label: t("mock") }, { value: "live", label: t("live") }]}
        onChange={(value) => { if (!busy && mode !== value) switchMode(value); }} />
      <Button variant="ghost" disabled={busy} className="ws-online" onClick={connect}
        title={t("setup") + " · " + window.location.hostname} aria-label={t("setup") + " · " + t(state)}>
        <i data-status={state} />
        <span>{mode === "mock" ? t("local") : t(state)}</span>
      </Button>
    </div>
    <div className="ws-hardware" title={t("unavailable")}>
      <Icon name="chip" size={16} />
      <span className="ws-health-text">{mode === "live" ? t(state) : t("local")}</span>
      <span>{t("profile")} {run?.profile ?? "—"}</span><span>{t("model")} {model ?? "—"}</span><span>{t("ram")} —</span>
    </div>
    <div className="ws-appearance">
      <label className="ws-season" title={t("theme")}>
        <SeasonIcon season={season} />
        <span>{label("theme." + season)}</span><Icon name="down" size={13} />
        <select aria-label={t("theme")} value={season} onChange={(e) => setSeason(e.target.value as LightTheme)}>
          {seasons.filter((s) => s !== "dark").map((s) => <option key={s} value={s}>{label("theme." + s)}</option>)}
        </select>
      </label>
      <Button role="switch" aria-checked={motion} variant="ghost" aria-label={label("motion.label")}
        title={paused ? t("motionPaused") : label("motion.label")} onClick={toggleMotion}><Icon name="wind" /></Button>
      <Button role="switch" aria-checked={dark} variant="ghost" aria-label={t("dark")} title={t("dark")}
        onClick={toggleDark}><SeasonIcon season={dark ? "summer" : "dark"} /></Button>
      <Button variant="ghost" aria-label={label("lang.label")} title={label("lang.label")}
        onClick={language}>{locale.toUpperCase()}</Button>
    </div>
    {panelButton("right")}
  </header>;
}

function AppShell({ mode, switchMode, token, setToken, locale, language, season, selectSeason,
  dark, toggleDark, motion, toggleMotion }: {
  mode: Mode; switchMode(value: Mode): void; token: string; setToken(value: string): void;
  locale: Locale; language(): void; season: LightTheme; selectSeason(value: LightTheme): void;
  dark: boolean; toggleDark(): void; motion: boolean; toggleMotion(): void;
}) {
  const [history, setHistory] = useState(() => readHistory(mode));
  const [mock] = useState(() => mode === "mock" ? mockAdapter(history) : undefined);
  const api = useMemo(() => mock ?? liveClient(token), [mock, token]);
  const [draft, setDraft] = useState(emptyDraft);
  const [run, setRun] = useState<Run>();
  const [health, setHealth] = useState<Health>();
  const [checking, setChecking] = useState(true);
  const [check, setCheck] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [settings, setSettings] = useState(!mock && !token);
  const [active, setActive] = useState(false);
  const panels = usePanels();
  const t = (key: string) => {
    const path = "workspace." + key;
    const text = translate(locale, path);
    return text === path ? key : text;
  };
  const selected = history.find((item) => item.run_id === run?.run_id);
  const blocked = !mock && !token;

  useEffect(() => {
    if (!writeHistory(mode, history)) setStorageError(true);
  }, [mode, history]);

  useEffect(() => {
    const controller = new AbortController();
    setChecking(true);
    const probe = async () => {
      try {
        const info = await api.health(controller.signal);
        if (!controller.signal.aborted) setHealth(info);
      } catch {
        if (!controller.signal.aborted) setHealth(undefined);
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    };
    void probe();
    const interval = !mock ? window.setInterval(probe, 60_000) : undefined;
    return () => { controller.abort(); clearInterval(interval); };
  }, [api, check, mock]);

  function connect() {
    if (busy) return;
    panels.close();
    if (mock) switchMode("live");
    else setSettings(true);
  }

  function save(value: string, remember: boolean) {
    if (!rememberToken(value, remember)) setStorageError(true);
    setToken(value);
    setSettings(false);
    setRun(undefined);
    setError("");
    setCheck((n) => n + 1);
  }

  // Always re-read the authoritative status after creating or deciding a run.
  async function perform(action: "create" | "read" | Decision, id = "") {
    if (busy || (action === "create" && !draft.prompt.trim())) return;
    panels.close();
    if (blocked) { connect(); return; }
    setBusy(true);
    setError("");
    let created = false;
    try {
      if (action === "create") {
        const summary = await api.createRun(draft);
        created = true;
        id = summary.run_id;
        const item = { ...summary, domain: draft.domain, effort: draft.effort,
          created: new Date().toISOString(), starred: false };
        setHistory((prev) => updateHistory(prev, item));
        setDraft(emptyDraft);
      } else if (action !== "read") {
        if (!run?.payload_hash || run.pending_gate !== "plan") return;
        id = run.run_id;
        await api.approve(id, action, run.payload_hash);
      }
      const details = await api.getRun(id);
      setHistory((prev) => updateHistory(prev, details));
      setRun(details);
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.status : 0;
      if (code === 401) setSettings(true);
      if (code === 0) setHealth(undefined);
      if (code === 409 || action === "approved" || action === "rejected") setRun(undefined);
      setError(created ? "found" : "err" + ([401, 404, 409, 422, 502, 503].includes(code) ? code : 0));
    } finally {
      setBusy(false);
    }
  }

  const theme = dark ? "dark" : season;
  const running = busy || run?.status === "queued";
  const editing = !run && draft.prompt.length > 0;
  return <div className="af-shell ws-shell" data-theme={theme} data-motion-active={active}>
    <SeasonalCanvas theme={theme} enabled={motion} isRunActive={health ? running : null}
      isEditing={editing} onActiveChange={setActive} />
    <div className="af-content ws-layout">
      <TopBar {...{ t, locale, language, panels, mode, switchMode, busy, health, checking, connect,
        run, season, dark, toggleDark, motion, toggleMotion }} setSeason={selectSeason} paused={motion && !active} />
      <div className="ws-legal"><Icon name="shield" size={14} /><DisclaimerBar locale={locale} /></div>
      <div className="ws-body">
        <Panel side="left" panels={panels} t={t}>
          <RunHistory {...{ t, busy, locale, mode, connect }} items={history} selected={run?.run_id}
            open={(id) => void perform("read", id)}
            create={() => {
              panels.close(); setRun(undefined); setError(""); setDraft(emptyDraft);
              requestAnimationFrame(() => document.querySelector("textarea")?.focus());
            }}
            star={(id) => setHistory((prev) => prev.map((row) =>
              row.run_id === id ? { ...row, starred: !row.starred } : row))} />
        </Panel>
        <main className="ws-main" aria-busy={busy}>
          {(error || storageError || blocked) && <div className="ws-alert" role="alert">
            <span>{t(error || (storageError ? "cacheError" : "needsToken"))}</span>
            {!mock && <Button onClick={connect}>{t("setup")}</Button>}
          </div>}
          {run && selected
            ? <RunDetail {...{ t, run, mock, busy, locale }} item={selected} key={run.run_id}
                refresh={() => void perform("read", run.run_id)} decide={(value) => void perform(value)} />
            : <Composer {...{ t, draft, busy }} change={setDraft} submit={() => void perform("create")}><Landscape /></Composer>}
        </main>
        <Panel side="right" panels={panels} t={t}>
          <Inspector {...{ t, busy, draft, run, mock, health, mode }} refresh={() => setCheck((n) => n + 1)} />
        </Panel>
      </div>
      {settings && <Connection {...{ t, save, health, checking }} configured={!!token}
        denied={error === "err401"} close={() => setSettings(false)} />}
    </div>
  </div>;
}

function ResearchApp() {
  const [token, setToken] = useState(savedToken);
  const [mode, switchMode] = useState<Mode>(token ? "live" : "mock");
  const [locale, setLocale] = useState<Locale>("vi");
  const [season, setSeason] = useState<LightTheme>("spring");
  const [dark, setDark] = useState(false);
  const [motion, setMotion] = useState(false);
  useEffect(() => syncDocumentLang(locale), [locale]);
  return <AppShell key={mode} {...{ token, setToken, mode, switchMode, locale, season, dark, motion }}
    language={() => setLocale(locale === "vi" ? "en" : "vi")}
    selectSeason={(value) => { setSeason(value); setDark(false); }}
    toggleDark={() => setDark(!dark)} toggleMotion={() => setMotion(!motion)} />;
}

export function App() {
  return window.location.pathname === "/components" ? <ComponentPreview /> : <ResearchApp />;
}

if (import.meta.vitest) {
  const { fireEvent, render, screen, within } = await import("@testing-library/react");
  const { enDict, viDict, flattenKeys } = await import("./i18n");
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.lang = "vi";
  });

  it("keeps Vietnamese and English workspace keys and substitutions aligned", () => {
    expect(flattenKeys(viDict)).toEqual(flattenKeys(enDict));
    for (const key of flattenKeys(viDict)) {
      const placeholders = (lang: Locale) => translate(lang, key).match(/\{\w+\}/g)?.sort() ?? [];
      expect(placeholders("vi")).toEqual(placeholders("en"));
    }
  });

  it("keeps each panel independent, remembers the layout and ignores shortcuts while typing", async () => {
    const { unmount } = render(<App />);
    await screen.findByLabelText(/Thiết lập kết nối · Đã kết nối/);
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "[" });
    expect(screen.getAllByRole("complementary")).toHaveLength(2);
    fireEvent.keyDown(document.body, { key: "[" });
    expect(screen.getByRole("complementary")).toHaveAccessibleName("Chi tiết lần chạy");
    fireEvent.keyDown(document.body, { key: "]" });
    expect(screen.queryByRole("complementary")).toBeNull();
    unmount();
    render(<App />);
    await screen.findByLabelText(/Thiết lập kết nối · Đã kết nối/);
    expect(screen.queryByRole("complementary")).toBeNull();
    fireEvent.keyDown(document.body, { key: "[" });
    expect(screen.getByRole("complementary")).toHaveAccessibleName("Lịch sử lần chạy");
  });

  it("creates and reopens a mock run without network requests or storing raw input", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const view = render(<App />);
    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(await screen.findByRole("alert")).toHaveTextContent("Hãy nhập câu hỏi");
    const value = crypto.randomUUID();
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    await screen.findByRole("article");
    const id = readHistory("mock")[0].run_id;
    expect(screen.getByText(id)).toBeInTheDocument();
    expect(JSON.stringify(localStorage).includes(value)).toBe(false);
    view.unmount();
    render(<App />);
    fireEvent.click(screen.getByText(new RegExp(id.slice(0, 8))));
    expect(await screen.findByText(id)).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("re-reads live S2 after creation and never mixes in sample history", async () => {
    rememberToken(crypto.randomUUID(), true);
    const id = crypto.randomUUID();
    const summary = { run_id: id, status: "queued" };
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ status: "ok", version: "test", database: "ok", models: [] }))
      .mockResolvedValueOnce(Response.json(summary, { status: 202 }))
      .mockResolvedValueOnce(Response.json({ ...summary, profile: "free", created: new Date(),
        domain: "generic", effort: "medium", steps: [], cost_usd: 0 }));
    vi.stubGlobal("fetch", fetcher);
    render(<App />);
    await screen.findByText("Đã kết nối · vtest");
    expect(screen.getByText("Chưa có lần chạy nào.")).toBeInTheDocument();
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: crypto.randomUUID() } });
    fireEvent.keyDown(input, { key: "Enter", metaKey: true });
    expect(await screen.findByText(id)).toBeInTheDocument();
    expect(readHistory("live").map((item) => item.run_id)).toEqual([id]);
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["/api/health", "/api/runs", "/api/runs/" + id]);
  });

  it("starts static in spring and switches palettes without starting the canvas", () => {
    const { container } = render(<ComponentPreview />);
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
    render(<ComponentPreview />);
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
    render(<ComponentPreview />);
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
