import {
  ApiError, domains, efforts, planDigest, runIdPattern,
  type Mode, type ResearchApi, type Run, type RunSummary, type Step,
} from "./client";
import { VERIFICATION_LABELS, type VerificationLabel } from "../lib/safe";

// Local view metadata only. The S2 API has no list route or star field.
export type HistoryItem = Pick<Run, "run_id" | "domain" | "effort" | "status" | "created"> & {
  starred: boolean;
  sample?: number;
};
const key = (mode: Mode) => "af.history.v1." + mode;
export const planningSteps = ["brief", "scope", "plan", "router"] as const;

function samples(): HistoryItem[] {
  return (["law_compare", "law_vn", "law_eu", "generic"] as const).map((domain, i) => ({
    run_id: crypto.randomUUID(), domain, sample: i, starred: i === 0,
    status: i === 1 ? "waiting_approval" : "completed",
    effort: i === 1 ? "high" : i === 3 ? "low" : "medium",
    created: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(),
  }));
}

export function readHistory(mode: Mode): HistoryItem[] {
  try {
    const raw = localStorage.getItem(key(mode));
    const items: HistoryItem[] = raw ? JSON.parse(raw) : [];
    if (Array.isArray(items) && items.length) {
      return items.filter((item) => item && runIdPattern.test(item.run_id)
        && domains.includes(item.domain) && efforts.includes(item.effort)
        && typeof item.status === "string" && typeof item.starred === "boolean"
        && Number.isFinite(Date.parse(item.created))
        && (item.sample === undefined || (mode === "mock" && Number.isInteger(item.sample)
          && item.sample >= 0 && item.sample < 4)));
    }
  } catch { /* Private browsing or an invalid cache should not block startup. */ }
  return mode === "mock" ? samples() : [];
}

export function writeHistory(mode: Mode, items: HistoryItem[]) {
  try {
    localStorage.setItem(key(mode), JSON.stringify(items.map(
      ({ run_id, domain, effort, status, created, starred, sample }) =>
        ({ run_id, domain, effort, status, created, starred, sample }),
    )));
    return true;
  } catch { return false; }
}

export function updateHistory(items: HistoryItem[], run: HistoryItem | Run) {
  const current = items.find((item) => item.run_id === run.run_id);
  const { run_id, created, domain, effort, status } = run;
  const item = { ...current, run_id, created, domain, effort, status, starred: current?.starred ?? false };
  return [item, ...items.filter((other) => other.run_id !== run_id)]
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
}

const files = ["brief.md", "scope.md", "plan.md", "run.yaml", "context.md", "draft.md",
  "sources.json", "verification.md", "final.md"] as const;
export type Artifact = typeof files[number];

function describe(item: HistoryItem): Run {
  const { run_id, created, domain, effort, status } = item;
  const names = [...planningSteps, ...(status === "completed" ? ["context_pack", "writer", "verifier"] : [])];
  const steps: Step[] = names.map((name, i) => ({
    id: "s" + (i + 1), name, cost_usd: 0, model: null, tier: null,
    status: name === "plan" && effort === "low" ? "skipped" : "done",
  }));
  return { run_id, created, domain, effort, status, profile: "free", steps, cost_usd: 0 };
}

function artifactText(run: Run, file: Artifact) {
  const { run_id, created, domain, effort, profile } = run;
  const steps = ["context_pack", "writer", "verifier"].map((agent, i) => ({
    id: "s" + (i + 5), agent, tier: "fast", effort, inputs: [["run.yaml"], ["context.md"], ["draft.md", "sources.json"]][i],
    outputs: [["context.md"], ["draft.md", "sources.json"], ["verification.md", "final.md"]][i],
    done_criteria: ["Mock"],
  }));
  const markdown = (meta: object, body = "") => "---\n" + JSON.stringify(meta, null, 2) + "\n---\n" + body;
  switch (file) {
    case "brief.md": return markdown({ run_id, created, effort, domain, language: "vi" },
      "## Ý định\n\n## Thực thể/khái niệm chính\n\n## Dàn ý đề xuất\n\n## Câu hỏi làm rõ\n\n## Giả định");
    case "scope.md": return markdown({
      output_type: "summary", length: { unit: "words", target: 500 }, language: "vi",
      citation_style: "APA", allowed_sources: [], jurisdictions: [], date_cutoff: null,
      forbidden: [], must_include: [],
    });
    case "plan.md": return markdown({ steps });
    case "run.yaml": return JSON.stringify({
      profile, steps: steps.map(({ id, tier, effort }) => ({ id, tier, effort, max_calls: 0 })),
      limits: { max_cost_usd: 0, max_calls: 0 },
    }, null, 2);
    case "sources.json": return "[]";
    case "verification.md": {
      const report = emptyReport();
      return [
        "| Nhận định | Nhãn | Nguồn | Locator | Ghi chú | Rule |",
        "|---|---|---|---|---|---|", "",
        ...VERIFICATION_LABELS.map((label) => label + " · " + report.counts[label]),
        "Nguồn bị loại · " + report.removedSources,
      ].join("\n");
    }
    // No synthetic research claims or citations.
    default: return "";
  }
}

const digestPlan = (run: Run) => planDigest(new TextEncoder().encode(artifactText(run, "plan.md")).buffer);

type AuditRow = {
  claim: string; label: VerificationLabel; source: string; locator: string; note: string; rules: string[];
};

function emptyReport() {
  const rows: AuditRow[] = [];
  const counts = Object.fromEntries(VERIFICATION_LABELS.map((label) => [label, 0]));
  return { rows, counts, removedSources: 0 };
}

// S3–S7 helpers are local projections. No speculative HTTP requests or wire schemas.
export function mockAdapter(initial: HistoryItem[] = []) {
  const runs = new Map(initial.map((item) => [item.run_id, describe(item)]));
  const schedules = new Map<string, Record<string, unknown>>();

  function find(id: string) {
    const run = runs.get(id);
    if (!run) throw new ApiError(404);
    return run;
  }
  function available(id: string) {
    return files.slice(0, find(id).status === "completed" ? files.length : 4);
  }
  const api: ResearchApi = {
    async health() { return { status: "ok", version: "Mock", database: "ok", models: [] }; },
    async createRun({ effort = "medium", domain = "generic" }) {
      const run_id = crypto.randomUUID();
      const status = effort === "high" ? "waiting_approval" : "queued";
      runs.set(run_id, describe({ run_id, domain, effort, status, created: new Date().toISOString(), starred: false }));
      return { run_id, status };
    },
    async getRun(id) {
      const run = structuredClone(find(id));
      if (run.status === "waiting_approval") {
        run.pending_gate = "plan";
        run.payload_hash = await digestPlan(run);
      }
      return run;
    },
    async approve(id, decision, hash): Promise<RunSummary> {
      const run = find(id);
      if (hash !== await digestPlan(run) || run.status !== "waiting_approval") throw new ApiError(409);
      const status = decision === "approved" ? "queued" : "cancelled";
      run.status = status;
      return { run_id: id, status };
    },
  };
  return {
    ...api,
    available,
    artifact(id: string, name: Artifact) {
      if (!available(id).includes(name)) throw new ApiError(404);
      return artifactText(find(id), name);
    },
    verification(id: string) {
      if (!available(id).includes("verification.md")) throw new ApiError(404);
      return emptyReport();
    },
    async *events(id: string) {
      for (const step of find(id).steps) yield { ...step };
    },
    searchVault(query: string) {
      const needle = query.normalize("NFC").toLowerCase();
      return Array.from(runs.keys()).flatMap((id) => available(id)
        .map((name) => "vault/runs/" + id + "/" + name).filter((path) => path.includes(needle)));
    },
    usage() { return { cost_usd: Array.from(runs.values()).reduce((n, r) => n + r.cost_usd, 0) }; },
    schedules: {
      list: () => structuredClone(Array.from(schedules.entries())),
      create(data: Record<string, unknown>) {
        const id = crypto.randomUUID();
        schedules.set(id, structuredClone(data));
        return id;
      },
      patch(id: string, changes: Record<string, unknown>) {
        if (!schedules.has(id)) throw new ApiError(404);
        schedules.set(id, { ...schedules.get(id), ...structuredClone(changes) });
      },
    },
  };
}

if (import.meta.vitest) {
  afterEach(() => localStorage.clear());

  it("isolates history, persists stars and never caches a prompt or a token", () => {
    const [item] = readHistory("mock");
    const extra = { ...item, prompt: "sensitive", token: "private" };
    writeHistory("mock", [extra]);
    expect(readHistory("live")).toEqual([]);
    expect(readHistory("mock")).toEqual([item]);
    expect(JSON.stringify(localStorage)).not.toMatch(/sensitive|private/);
  });

  it("keeps the plan gate closed on stale decisions and accepts exactly one decision", async () => {
    vi.stubGlobal("crypto", { randomUUID: crypto.randomUUID.bind(crypto),
      subtle: { digest: async () => new ArrayBuffer(32) } });
    const mock = mockAdapter();
    const { run_id } = await mock.createRun({ prompt: "sample", effort: "high" });
    const run = await mock.getRun(run_id);
    expect(run.pending_gate).toBe("plan");
    await expect(mock.approve(run_id, "approved", "wrong")).rejects.toMatchObject({ status: 409 });
    expect((await mock.approve(run_id, "rejected", run.payload_hash!)).status).toBe("cancelled");
    await expect(mock.approve(run_id, "approved", run.payload_hash!)).rejects.toMatchObject({ status: 409 });
    expect(() => mock.artifact(run_id, "final.md")).toThrow(ApiError);
  });

  it("provides local artifacts, audit, progress, vault, usage and schedule operations without HTTP", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const initial = samples();
    const mock = mockAdapter(initial);
    const id = initial[0].run_id;
    expect(mock.artifact(id, "plan.md")).toContain("done_criteria");
    expect(mock.artifact(id, "final.md")).toBe("");
    const report = mock.verification(id);
    expect(report.rows).toEqual([]);
    expect(Object.keys(report.counts)).toEqual(VERIFICATION_LABELS);
    expect(report.removedSources).toBe(0);
    const steps = [];
    for await (const step of mock.events(id)) steps.push(step);
    expect(steps).toHaveLength(7);
    expect(mock.searchVault("brief.md")).toHaveLength(initial.length);
    expect(mock.usage().cost_usd).toBe(0);
    const entry = mock.schedules.create({ enabled: true });
    mock.schedules.patch(entry, { enabled: false });
    expect(mock.schedules.list()).toEqual([[entry, { enabled: false }]]);
    expect(fetch).not.toHaveBeenCalled();
  });
}
