import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type SeasonTheme = "spring" | "summer" | "autumn" | "winter" | "dark";

export interface SeasonalCanvasProps {
  theme: SeasonTheme;
  /** Default false per docs/design.md §2.4 */
  enabled: boolean;
  /** true = active run processing, false = idle, null = unknown/disconnected */
  isRunActive: boolean | null;
  isEditing?: boolean;
  onActiveChange?: (active: boolean) => void;
}

interface Particle {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  phase: number;
  alpha: number;
  colorIdx: number;
}

const MAX_PARTICLES = 20;

const SEASON_COLORS: Record<Exclude<SeasonTheme, "dark">, string[]> = {
  spring: ["#F4B6C2", "#FAD2DB", "#F7C6A3"],
  summer: ["#F6C85F", "#8ED3DE", "#F9E0A2"],
  autumn: ["#DE8E4F", "#E7B162", "#C96F4B"],
  winter: ["#98C9E8", "#C6E2F5", "#FFFFFF"],
};

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState<boolean>(() =>
    typeof document === "undefined" ? true : !document.hidden,
  );

  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return visible;
}

function makeParticle(
  width: number,
  height: number,
  season: Exclude<SeasonTheme, "dark">,
  randomY: boolean,
): Particle {
  const r = Math.random();
  return {
    x: Math.random() * Math.max(width, 1),
    y: randomY ? Math.random() * Math.max(height, 1) : -16,
    size: season === "summer" ? 2 + r * 3.5 : season === "winter" ? 2.2 + r * 3 : 5 + r * 5.5,
    vx: (Math.random() - 0.35) * 0.42,
    vy: season === "summer" ? -0.18 - r * 0.2 : season === "winter" ? 0.34 + r * 0.4 : 0.38 + r * 0.5,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.016,
    phase: Math.random() * Math.PI * 2,
    alpha: season === "summer" ? 0.3 + r * 0.32 : 0.4 + r * 0.3,
    colorIdx: Math.floor(Math.random() * 3),
  };
}

/**
 * Lightweight ambient seasonal layer (docs/design.md §2.4).
 * - Renders ONLY the static radial glow when off or paused.
 * - Does NOT mount <canvas> or schedule requestAnimationFrame unless:
 *   enabled === true && visible && !reducedMotion && isRunActive === false && theme !== "dark"
 */
export function SeasonalCanvas({
  theme,
  enabled,
  isRunActive,
  isEditing = false,
  onActiveChange,
}: SeasonalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const visible = useDocumentVisible();

  const shouldAnimate =
    enabled && visible && !reducedMotion && !isEditing && isRunActive === false && theme !== "dark";

  useLayoutEffect(() => {
    if (!shouldAnimate) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const season: Exclude<SeasonTheme, "dark"> = theme;
    const colors = SEASON_COLORS[season];
    let width = 0;
    let height = 0;
    let rafId = 0;
    let t = 0;
    let previous = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const count = season === "summer" ? 16 : MAX_PARTICLES;
    const particles: Particle[] = Array.from({ length: count }, () =>
      makeParticle(width, height, season, true),
    );

    const drawParticle = (p: Particle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;

      if (season === "spring") {
        ctx.fillStyle = colors[p.colorIdx];
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (season === "summer") {
        ctx.fillStyle = colors[p.colorIdx];
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (season === "autumn") {
        ctx.fillStyle = colors[p.colorIdx];
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.quadraticCurveTo(p.size * 0.85, -p.size * 0.1, 0, p.size);
        ctx.quadraticCurveTo(-p.size * 0.85, -p.size * 0.1, 0, -p.size);
        ctx.fill();
      } else {
        ctx.strokeStyle = colors[p.colorIdx];
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(p.size, 0);
          ctx.stroke();
          ctx.rotate(Math.PI / 3);
        }
      }
      ctx.restore();
    };

    const tick = (now: number) => {
      // Limit canvas work on high-refresh displays and keep speed independent of FPS.
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden || (previous && now - previous < 1000 / 30 - 1)) return;
      const step = previous ? Math.min((now - previous) * 0.06, 3) : 1;
      previous = now;
      ctx.clearRect(0, 0, width, height);
      t += 0.015 * step;
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.x += (p.vx + Math.sin(t + p.phase) * 0.28) * step;
        p.y += p.vy * step;
        p.rot += p.vrot * step;
        if (season === "summer") {
          if (p.y < -12) {
            particles[i] = { ...makeParticle(width, height, season, false), y: height + 10 };
          }
        } else if (p.y > height + 16) {
          particles[i] = makeParticle(width, height, season, false);
        }
        if (p.x > width + 20) p.x = -16;
        if (p.x < -20) p.x = width + 16;
        drawParticle(particles[i]);
      }
    };

    window.addEventListener("resize", resize);
    rafId = window.requestAnimationFrame(tick);
    onActiveChange?.(true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      onActiveChange?.(false);
    };
  }, [shouldAnimate, theme, onActiveChange]);

  return (
    <>
      <div className="af-season-glow" aria-hidden="true" />
      {shouldAnimate ? (
        <canvas
          ref={canvasRef}
          className="af-season-canvas"
          aria-hidden="true"
          data-testid="seasonal-canvas"
        />
      ) : null}
    </>
  );
}

if (import.meta.vitest) {
  const { act, render } = await import("@testing-library/react");

  function simulateBrowser(reduced = false) {
    const preference = Object.assign(new EventTarget(), { matches: reduced });
    vi.stubGlobal("matchMedia", () => preference);
    const context = {
      save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
      setTransform: vi.fn(), clearRect: vi.fn(), beginPath: vi.fn(),
      ellipse: vi.fn(), fill: vi.fn(), arc: vi.fn(), moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(), stroke: vi.fn(), lineTo: vi.fn(),
    };
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(context as unknown as CanvasRenderingContext2D);
    const pending = new Map<number, FrameRequestCallback>();
    let id = 0;
    const request = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      pending.set(++id, callback);
      return id;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((handle) => pending.delete(handle));
    return { preference, context, getContext, request, pending };
  }

  it("never initializes the canvas with reduced motion, even when enabled", () => {
    const { request, getContext } = simulateBrowser(true);
    const { container } = render(<SeasonalCanvas theme="spring" enabled isRunActive={false} />);
    expect(container.querySelector("canvas")).toBeNull();
    expect(getContext).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it.each(["spring", "summer", "autumn", "winter"] as const)(
    "draws at most 20 particles in a single loop for %s", (theme) => {
      const { pending, context } = simulateBrowser();
      const { unmount } = render(<SeasonalCanvas theme={theme} enabled isRunActive={false} />);
      expect(pending.size).toBe(1);
      const [[id, draw]] = pending;
      pending.delete(id);
      draw(100);
      expect(context.save).toHaveBeenCalledTimes(theme === "summer" ? 16 : 20);
      expect(pending.size).toBe(1);
      unmount();
      expect(pending.size).toBe(0);
    },
  );

  it("stops on OS or visibility changes and resumes only while idle", () => {
    const { preference, pending } = simulateBrowser();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const idle = <SeasonalCanvas theme="spring" enabled isRunActive={false} />;
    const { rerender, container } = render(idle);
    const expectActive = (active: boolean) => {
      expect(pending.size).toBe(Number(active));
      expect(container.querySelectorAll("canvas")).toHaveLength(Number(active));
    };
    expectActive(true);
    hidden.mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expectActive(false);
    hidden.mockReturnValue(false);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expectActive(true);
    act(() => preference.dispatchEvent(Object.assign(new Event("change"), { matches: true })));
    expectActive(false);
    hidden.mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    act(() => preference.dispatchEvent(Object.assign(new Event("change"), { matches: false })));
    expectActive(false);
    hidden.mockReturnValue(false);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expectActive(true);
    for (const props of [
      { isRunActive: true }, { isRunActive: null }, { isEditing: true },
      { enabled: false }, { theme: "dark" as const },
    ]) {
      rerender(<SeasonalCanvas theme="summer" enabled isRunActive={false} {...props} />);
      expectActive(false);
      rerender(idle);
      expectActive(true);
    }
  });
}
