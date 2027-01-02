import { useRef, useState, type ReactNode } from "react";
import { domains, efforts, planDigest, type CreateRun, type Decision, type Health, type Mode, type Run } from "../api/client";
import { planningSteps, type Artifact, type HistoryItem, type mockAdapter } from "../api/mockAdapter";
import { translate, type Locale } from "../i18n";
import { toNFC } from "../lib/safe";
import { Button, Kbd, SegmentedControl, UnderlineTabs } from "./primitives";

const icons = {
  left: "M3 4h18v16H3zM9 4v16", right: "M3 4h18v16H3zM15 4v16",
  plus: "M12 4v16M4 12h16", close: "M5 5l14 14M19 5L5 19",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  filter: "M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  star: "M12 2.5l3 6 6.7 1-4.9 4.7 1.2 6.6-6-3.1-6 3.1 1.2-6.6L2.3 9.5l6.7-1Z",
  time: "M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2",
  arrow: "M5 19L19 5M6 5h13v13", next: "M5 12h14m-6-6 6 6-6 6",
  check: "M4 12l5 5 11-11", down: "M6 9l6 6 6-6",
  file: "M5 3h9l5 5v13H5ZM14 3v5h5M9 12h6m-6 4h5",
  book: "M12 6C9 4 6 4 2 4v14q6-1 10 2 4-3 10-2V4q-7 0-10 2v14",
  refresh: "M21 4v6h-6M3 20v-6h6M21 10A9 9 0 0 0 4.1 7M3 14a9 9 0 0 0 16.9 3",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18Z",
  scale: "M12 3v17m-5 1h10M3 7l18-2M5 7l-3 7q3 3 6 0L5 7ZM19 6l-3 7q3 3 6 0L19 6Z",
  shield: "M12 2l8 3v7q0 6-8 10-8-4-8-10V5ZM12 8v5m0 3h.01",
  chip: "M5 5h14v14H5zM9 9h6v6H9ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3",
  wind: "M3 8h10a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M4 16h9a3 3 0 1 1-3 3",
  plug: "M8 3v6m8-6v6M5 9h14v3a7 7 0 0 1-14 0zM12 19v3",
  pen: "M4 16L17 3l4 4L8 20l-5 1ZM14 6l4 4",
};
export function Icon({ name, size = 17 }: { name: keyof typeof icons; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>;
}

type T = (key: string) => string;
type Draft = Required<CreateRun>;
type Base = { t: T; busy: boolean };
type Mock = ReturnType<typeof mockAdapter>;
function title(t: T, item: HistoryItem) {
  return item.sample === undefined ? t(item.domain) + " · " + item.run_id.slice(0, 8) : t("idea" + item.sample);
}

function date(value: string, locale: Locale) {
  return new Date(value).toLocaleDateString(locale, { month: "short", day: "numeric" });
}

export function RunHistory({ t, busy, locale, items, selected, create, open, star, connect, mode }: Base & {
  locale: Locale; items: HistoryItem[]; selected?: string; mode: Mode;
  create(): void; open(id: string): void; star(id: string): void; connect(): void;
}) {
  const [query, setQuery] = useState("");
  const [filtering, setFiltering] = useState(false);
  const [filters, setFilters] = useState({ domain: "", effort: "", status: "" });
  const [onlyStars, setOnlyStars] = useState(false);
  const [byId, setById] = useState(false);
  const [id, setId] = useState("");
  const needle = toNFC(query).trim().toLocaleLowerCase(locale);
  const matches = items.filter((item) =>
    (!filters.domain || item.domain === filters.domain)
    && (!filters.effort || item.effort === filters.effort)
    && (!filters.status || item.status === filters.status)
    && (!onlyStars || item.starred)
    && toNFC([title(t, item), item.run_id, t(item.domain), t(item.status), t(item.effort)]
      .join(" ")).toLocaleLowerCase(locale).includes(needle));
  const choices = { domain: domains, effort: efforts, status: [...new Set(items.map((item) => item.status))] };
  const active = Object.values(filters).some(Boolean);

  return <div className="ws-history">
    <Button className="ws-new" disabled={busy} onClick={create}><Icon name="plus" />{t("new")}</Button>
    <div className="ws-line">
      <h2>{t("sidebar")}</h2>
      <Button variant="ghost" aria-label={t("onlyStars")} title={t("onlyStars")} aria-pressed={onlyStars}
        onClick={() => setOnlyStars(!onlyStars)}><Icon name="star" size={15} /></Button>
      <Button variant="ghost" aria-label={t("filter")} title={t("filter")} aria-expanded={filtering}
        className={active ? "is-active" : ""} onClick={() => setFiltering(!filtering)}><Icon name="filter" /></Button>
    </div>
    <label className="ws-find">
      <Icon name="search" size={16} />
      <input type="search" aria-label={t("search")} placeholder={t("search")} value={query}
        onChange={(event) => setQuery(event.target.value)} />
    </label>
    {filtering && <div className="ws-filters">
      {(["domain", "effort", "status"] as const).map((field) => <label key={field}>
        {t(field)}
        <select value={filters[field]} onChange={(e) => setFilters({ ...filters, [field]: e.target.value })}>
          <option value="">{t("all")}</option>
          {choices[field].map((key) => <option key={key} value={key}>{t(key)}</option>)}
        </select>
      </label>)}
      <Button variant="ghost" onClick={() => {
        setFilters({ domain: "", effort: "", status: "" }); setOnlyStars(false); setQuery("");
      }}>{t("clear")}</Button>
    </div>}
    <div className="ws-list">
      {!matches.length && <p className="af-muted">{t(items.length ? "noResults" : "none")}</p>}
      {[true, false].map((starred) => {
        const rows = matches.filter((item) => item.starred === starred);
        return rows.length > 0 && <section key={String(starred)}>
          <h3>{t(starred ? "starred" : "recent")}</h3>
          {rows.map((item) => <div className="ws-row" key={item.run_id} data-selected={item.run_id === selected}>
            <button className="ws-entry" disabled={busy} onClick={() => open(item.run_id)}
              aria-current={item.run_id === selected ? "page" : undefined} title={title(t, item)}>
              <span>{title(t, item)}</span>
              <small><i data-status={item.status} />{t(item.status)} · {date(item.created, locale)}</small>
            </button>
            <Button variant="ghost" className="ws-star" aria-pressed={item.starred}
              aria-label={t(starred ? "unstar" : "star") + " · " + title(t, item)}
              onClick={() => star(item.run_id)}><Icon name="star" size={15} /></Button>
          </div>)}
        </section>;
      })}
    </div>
    {mode === "live" && <>
      <Button variant="ghost" aria-expanded={byId} onClick={() => setById(!byId)}><Icon name="file" />{t("open")}</Button>
      {byId && <form className="ws-by-id" onSubmit={(e) => { e.preventDefault(); open(id.trim()); }}>
        <input required placeholder={t("id")} aria-label={t("id")} value={id} onChange={(event) => setId(event.target.value)} />
        <Button type="submit" disabled={busy} aria-label={t("openRun")}><Icon name="next" /></Button>
      </form>}
    </>}
    <footer>
      <Button variant="ghost" onClick={connect}><Icon name="plug" />{t("connection")}</Button>
      <a href="/components" target="_blank" rel="noopener noreferrer" title={t("library")} aria-label={t("library")}><Icon name="book" /></a>
    </footer>
  </div>;
}

export function Composer({ t, busy, draft, change, submit, children }: Base & {
  draft: Draft; change(next: Draft): void; submit(): void; children: ReactNode;
}) {
  const ideas = ["law_compare", "law_vn", "law_eu"] as const;
  const question = useRef<HTMLTextAreaElement>(null);
  const [invalid, setInvalid] = useState(false);
  function send() {
    if (draft.prompt.trim()) submit();
    else {
      setInvalid(true);
      question.current?.focus();
    }
  }
  return <div className="ws-compose">
    <div className="ws-art">{children}</div>
    <h1>{t("question")}</h1>
    <form className="af-surface ws-editor" onSubmit={(event) => { event.preventDefault(); send(); }}>
      <textarea ref={question} rows={4} value={draft.prompt} aria-label={t("prompt")} placeholder={t("hint")}
        disabled={busy} aria-required="true" aria-invalid={invalid}
        onChange={(event) => { setInvalid(false); change({ ...draft, prompt: event.target.value }); }}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send();
          }
        }} />
      {invalid && <p role="alert" className="af-muted">{t("required")}</p>}
      <div className="ws-command">
        <label className="ws-domain">
          <Icon name="scale" />
          <select aria-label={t("domain")} disabled={busy} value={draft.domain}
            onChange={(e) => change({ ...draft, domain: e.target.value as Draft["domain"] })}>
            {domains.map((domain) => <option key={domain} value={domain}>{t(domain)}</option>)}
          </select>
        </label>
        <SegmentedControl ariaLabel={t("effort")} value={draft.effort}
          options={efforts.map((value) => ({ value, label: t(value) }))}
          onChange={(effort) => { if (!busy) change({ ...draft, effort }); }} />
        <Button variant="primary" type="submit" disabled={busy} aria-keyshortcuts="Control+Enter Meta+Enter">
          {t(busy ? "busy" : "submit")} <Kbd>Ctrl ↵</Kbd>
        </Button>
      </div>
    </form>
    <div className="ws-ideas">
      <h2>{t("suggest")}</h2>
      {ideas.map((domain, i) => <button type="button" key={domain} disabled={busy} onClick={() => {
        change({ ...draft, prompt: t("idea" + i), domain });
        setInvalid(false);
        question.current?.focus();
      }}>
        <Icon name={i === 0 ? "scale" : i === 1 ? "book" : "globe"} />
        <span>{t("idea" + i)}</span><Icon name="arrow" size={15} />
      </button>)}
    </div>
  </div>;
}

export function Inspector({ t, run, draft, mock, health, refresh, busy, mode }: Base & {
  run?: Run; draft: Draft; mock?: Mock; health?: Health; refresh(): void; mode: Mode;
}) {
  const [tab, setTab] = useState<"summary" | "artifacts">("summary");
  const [file, setFile] = useState<Artifact>();
  const steps = run ? run.steps : planningSteps.map((name) => ({ id: name, name, status: "pending" }));
  return <div className="ws-details">
    <h2>{t("inspect")}</h2>
    <UnderlineTabs ariaLabel={t("inspect")} idPrefix="inspector" value={tab}
      options={(["summary", "artifacts"] as const).map((value) => ({ value, label: t(value) }))}
      onChange={setTab} />
    <section id="inspector-panel-summary" aria-labelledby="inspector-tab-summary" role="tabpanel" hidden={tab !== "summary"}>
      <dl>
        <dt>{t("status")}</dt><dd><i data-status={run?.status} />{t(run?.status ?? "draft")}</dd>
        <dt>{t("domain")}</dt><dd>{t((run ?? draft).domain)}</dd>
        <dt>{t("effort")}</dt><dd>{t((run ?? draft).effort)}</dd>
        {run && <><dt>{t("cost")}</dt><dd className="af-mono">{run.cost_usd} USD</dd></>}
      </dl>
      <h3>{t("planning")}</h3>
      <ol className="ws-steps">
        {steps.map((step, index) => <li key={step.id}>
          <span data-state={step.status}>{step.status === "done" ? <Icon name="check" size={14} /> : index + 1}</span>
          {t(step.name)}<small>{t(step.status)}</small>
        </li>)}
      </ol>
      <div className="ws-service">
        <div className="ws-line">
          <Icon name="plug" /><strong>{t(mode === "live" ? "connection" : "mock")}</strong>
          <Button variant="ghost" disabled={busy} aria-label={t("retry")} title={t("retry")}
            onClick={refresh}><Icon name="refresh" size={15} /></Button>
        </div>
        {mode === "live" ? <p>{health ? t("ok") + " · v" + health.version : t("offline")}</p> : <p>{t("mockNotice")}</p>}
        {health && health.models.length > 0 && <p>{t("available")} · {health.models.join(", ")}</p>}
      </div>
    </section>
    <section id="inspector-panel-artifacts" aria-labelledby="inspector-tab-artifacts" role="tabpanel"
      hidden={tab !== "artifacts"} className="ws-files">
      {!run ? <p>{t("emptyFiles")}</p> : !mock ? <>
        <p>{t("unreadable")}</p><code>vault/runs/{run.run_id}/</code>
      </> : <>
        {mock.available(run.run_id).map((name) => <Button key={name} variant="ghost"
          aria-pressed={file === name} onClick={() => setFile(name)}><Icon name="file" />{name}</Button>)}
        {file && mock.available(run.run_id).includes(file) && <pre>{mock.artifact(run.run_id, file) || t("emptyFile")}</pre>}
      </>}
    </section>
  </div>;
}

function PlanReview({ t, run, mock, busy, decide }: Base & {
  run: Run; mock?: Mock; decide(decision: Decision): void;
}) {
  const [contents, setContents] = useState(() => mock?.artifact(run.run_id, "plan.md") ?? "");
  const [invalid, setInvalid] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [reading, setReading] = useState(false);
  async function load(file?: File) {
    setReviewed(false);
    setInvalid(false);
    setContents("");
    if (!file) return;
    setReading(true);
    try {
      const data = await file.arrayBuffer();
      if (await planDigest(data) !== run.payload_hash) setInvalid(true);
      else setContents(new TextDecoder("utf-8", { fatal: true }).decode(data));
    } catch { setInvalid(true); }
    finally { setReading(false); }
  }
  return <section className="af-surface ws-gate">
    <h2>{t("review")}</h2>
    <code>{run.payload_hash}</code>
    {!mock && <label>{t("choose")}
      <code>vault/runs/{run.run_id}/plan.md</code>
      <input type="file" accept=".md" disabled={busy || reading} onChange={(event) => {
        void load(event.target.files?.[0]); event.target.value = "";
      }} />
    </label>}
    {invalid && <p role="alert">{t("mismatch")}</p>}
    {contents && <>
      <pre>{contents}</pre>
      <label><input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> {t("reviewed")}</label>
      <div className="ws-line">
        <Button variant="primary" disabled={busy || !reviewed} onClick={() => decide("approved")}>{t("approve")}</Button>
        <Button variant="danger-quiet" disabled={busy || !reviewed} onClick={() => decide("rejected")}>{t("reject")}</Button>
      </div>
    </>}
  </section>;
}

export function RunDetail({ t, busy, run, item, mock, refresh, decide, locale }: Base & {
  run: Run; item: HistoryItem; mock?: Mock; refresh(): void; decide(decision: Decision): void; locale: Locale;
}) {
  return <article className="ws-run">
    <div className="ws-line"><span><i data-status={run.status} />{t(run.status)}</span>
      <Button onClick={refresh} disabled={busy}><Icon name="refresh" size={15} />{t("refresh")}</Button>
    </div>
    <h1>{title(t, item)}</h1>
    <p className="af-muted">{t("created")} · {new Date(run.created).toLocaleString(locale)}</p>
    <code>{run.run_id}</code>
    {run.status === "queued" && run.steps.length === 4 && <p>{t("ready")}</p>}
    {run.pending_gate === "plan" && run.status === "waiting_approval" && run.payload_hash &&
      <PlanReview key={run.run_id + run.payload_hash} {...{ t, busy, run, mock, decide }} />}
    <section className="af-surface ws-results">
      <h2>{t("planning")}</h2>
      {run.steps.map((step) => <div className="ws-line" key={step.id}>
        <strong>{t(step.name)}</strong>
        <small>{[step.model, step.tier].filter(Boolean).join(" · ")}</small>
        <span><i data-status={step.status} />{t(step.status)}</span>
      </div>)}
      {!run.steps.length && <p>{t("pending")}</p>}
    </section>
  </article>;
}

if (import.meta.vitest) {
  const { fireEvent, render, screen } = await import("@testing-library/react");
  const { readHistory } = await import("../api/mockAdapter");
  const t = (key: string) => translate("vi", "workspace." + key);
  it("filters history by normalized Vietnamese text, domain, depth, status and stars", () => {
    const items = readHistory("mock");
    render(<RunHistory {...{ t, items }} mode="mock" locale="vi" busy={false} create={vi.fn()}
      connect={vi.fn()} open={vi.fn()} star={vi.fn()} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "DỮ LIỆU".normalize("NFD") } });
    expect(screen.getByText(t("idea0"))).toBeInTheDocument();
    expect(screen.queryByText(t("idea1"))).toBeNull();
    fireEvent.click(screen.getByLabelText(t("filter")));
    for (const [field, value] of [["domain", "law_eu"], ["effort", "medium"], ["status", "completed"]]) {
      fireEvent.change(screen.getByLabelText(t(field)), { target: { value } });
    }
    expect(screen.getByText(t("idea2"))).toBeInTheDocument();
    expect(screen.queryByText(t("idea0"))).toBeNull();
    fireEvent.click(screen.getByLabelText(t("onlyStars")));
    expect(screen.getByText(t("noResults"))).toBeInTheDocument();
  });
}
