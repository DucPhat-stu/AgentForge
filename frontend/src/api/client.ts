export const domains = ["law_vn", "law_eu", "law_compare", "generic"] as const;
export const efforts = ["low", "medium", "high"] as const;
export type Domain = typeof domains[number];
export type Effort = typeof efforts[number];
export type Mode = "mock" | "live";
export type Decision = "approved" | "rejected";
export type Health = { status: "ok"; version: string; database: "ok"; models: string[] };
export type CreateRun = { prompt: string; effort?: Effort; domain?: Domain };
export type RunSummary = { run_id: string; status: string };
export type Step = {
  id: string; name: string; status: string;
  model: string | null; tier: string | null; cost_usd: number;
};
export type Run = RunSummary & {
  created: string;
  domain: Domain;
  effort: Effort;
  profile: "free" | "hybrid" | "paid";
  steps: Step[];
  cost_usd: number;
  pending_gate?: "plan";
  payload_hash?: string;
};

export interface ResearchApi {
  health(signal?: AbortSignal): Promise<Health>;
  createRun(input: CreateRun): Promise<RunSummary>;
  getRun(id: string): Promise<Run>;
  approve(id: string, decision: Decision, hash: string): Promise<RunSummary>;
}

export class ApiError extends Error {
  constructor(readonly status: number) {
    // Error bodies may echo prompt text or credentials.
    super(String(status));
  }
}

export const runIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const hashPattern = /^[a-f0-9]{64}$/;
const routes = { health: "/api/health", runs: "/api/runs" };
const tokenKey = "af.s2.session";

export function savedToken() {
  try { return sessionStorage.getItem(tokenKey) ?? ""; }
  catch { return ""; }
}

export function rememberToken(token: string, remember: boolean) {
  try {
    sessionStorage.removeItem(tokenKey);
    if (remember && token) sessionStorage.setItem(tokenKey, token);
    return true;
  } catch {
    return false;
  }
}

export async function planDigest(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function runPath(id: string) {
  if (!runIdPattern.test(id)) throw new ApiError(422);
  return routes.runs + "/" + id;
}

function checkSummary<T extends RunSummary>(value: T, id?: string) {
  if (!value || !runIdPattern.test(value.run_id) || (id && value.run_id !== id)
    || typeof value.status !== "string") throw new ApiError(502);
  return value;
}

export function liveClient(token: string): ResearchApi {
  async function request<T>(url: string, body?: object, signal?: AbortSignal): Promise<T> {
    const headers: Record<string, string> = {};
    if (url !== routes.health) {
      if (!token.trim()) throw new ApiError(401);
      headers.Authorization = "Bearer " + token.trim();
    }
    if (body) headers["Content-Type"] = "application/json";
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, 30_000);
    if (signal?.aborted) cancel();
    signal?.addEventListener("abort", cancel);
    try {
      const result = await fetch(url, {
        method: body ? "POST" : "GET", headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal, credentials: "omit", cache: "no-store", redirect: "error",
      });
      if (!result.ok) throw new ApiError(result.status);
      return await result.json() as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(0);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }

  return {
    async health(signal) {
      const health = await request<Health>(routes.health, undefined, signal);
      if (health?.status !== "ok" || health.database !== "ok" || typeof health.version !== "string"
        || !Array.isArray(health.models) || !health.models.every((model) => typeof model === "string")) {
        throw new ApiError(502);
      }
      return health;
    },
    async createRun({ prompt, effort, domain }) {
      return checkSummary(await request<RunSummary>(routes.runs, { prompt, effort, domain }));
    },
    async getRun(id) {
      const run = checkSummary(await request<Run>(runPath(id)), id);
      if (!domains.includes(run.domain) || !efforts.includes(run.effort)
        || !["free", "hybrid", "paid"].includes(run.profile)
        || !Number.isFinite(Date.parse(run.created)) || !Number.isFinite(run.cost_usd)
        || !Array.isArray(run.steps) || run.steps.some((step) =>
          !step || typeof step.name !== "string" || typeof step.id !== "string"
          || typeof step.status !== "string" || (step.model !== null && typeof step.model !== "string"))
        || (run.status === "waiting_approval" && (run.pending_gate !== "plan"
          || !hashPattern.test(run.payload_hash ?? "")))) throw new ApiError(502);
      return run;
    },
    async approve(id, decision, hash) {
      if (!hashPattern.test(hash)) throw new ApiError(422);
      return checkSummary(await request<RunSummary>(runPath(id) + "/approve", {
        gate: "plan", decision, payload_hash: hash,
      }), id);
    },
  };
}

if (import.meta.vitest) {
  const id = crypto.randomUUID();
  const summary = { run_id: id, status: "waiting_approval" };
  const hash = "a".repeat(64);
  const token = crypto.randomUUID();

  it("sends credentials only on protected S2 requests and binds approval to the returned hash", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ status: "ok", version: "test", database: "ok", models: [] }))
      .mockResolvedValueOnce(Response.json(summary, { status: 202 }))
      .mockResolvedValueOnce(Response.json({ ...summary, domain: "generic", effort: "high", profile: "free",
        steps: [], created: new Date(), cost_usd: 0, pending_gate: "plan", payload_hash: hash }))
      .mockResolvedValueOnce(Response.json({ ...summary, status: "queued" }));
    vi.stubGlobal("fetch", fetcher);
    const api = liveClient(token);
    await api.health();
    const input = { prompt: "sample", effort: "high" } as const;
    const created = await api.createRun(input);
    const run = await api.getRun(created.run_id);
    await api.approve(id, "approved", run.payload_hash!);
    expect(fetcher.mock.calls.map(([url, init]) => [init.method, url])).toEqual([
      ["GET", "/api/health"], ["POST", "/api/runs"], ["GET", "/api/runs/" + id],
      ["POST", "/api/runs/" + id + "/approve"],
    ]);
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBeUndefined();
    for (const [, init] of fetcher.mock.calls.slice(1)) {
      expect(init.headers.Authorization === "Bearer " + token).toBe(true);
      expect(init.redirect).toBe("error");
    }
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual(input);
    expect(JSON.parse(fetcher.mock.calls[3][1].body)).toEqual({
      gate: "plan", decision: "approved", payload_hash: hash,
    });
  });

  it("blocks unauthenticated calls and unsafe IDs, and never forwards error bodies", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("sensitive", { status: 409 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(liveClient("").getRun(id)).rejects.toMatchObject({ status: 401 });
    await expect(liveClient(token).getRun("../health")).rejects.toMatchObject({ status: 422 });
    expect(fetcher).not.toHaveBeenCalled();
    await expect(liveClient(token).approve(id, "rejected", hash)).rejects.toMatchObject({ status: 409, message: "409" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("only retains credentials for the session after opt-in", () => {
    rememberToken(token, true);
    expect(savedToken() === token).toBe(true);
    rememberToken(token, false);
    expect(savedToken()).toBe("");
    expect(JSON.stringify(localStorage).includes(token)).toBe(false);
  });
}
