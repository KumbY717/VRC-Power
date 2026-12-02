// Glass style helpers: the "clarity" slider and the opt-in effects (pointer glow, click ripple, refraction).
// Plain DOM + CSS only, and nothing here runs unless the person turned it on, so Glass stays light by default.

/** 0 = most frosted, 100 = most see-through. */
export const GLASS_CLEAR_DEFAULT = 50;

export const clampClear = (n: unknown): number =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : GLASS_CLEAR_DEFAULT;

/** How much of the surface colour is kept (in %) for cards and for the panels floating over the map. */
export function glassAlphas(clear: number): { card: number; map: number } {
  const t = clampClear(clear);
  return { card: Math.round(84 - t * 0.64), map: Math.round(78 - t * 0.62) };
}

/** Sets or clears the clarity variables on <html>. High contrast keeps cards nearly solid, so it clears them. */
export function applyGlassClarity(el: HTMLElement, on: boolean, clear: number) {
  if (!on) {
    el.style.removeProperty("--glass-card-a");
    el.style.removeProperty("--glass-a");
    return;
  }
  const a = glassAlphas(clear);
  el.style.setProperty("--glass-card-a", `${a.card}%`);
  el.style.setProperty("--glass-a", `${a.map}%`);
}

/** Refraction bends the backdrop with an SVG filter, which only Chrome and Edge (Chromium) accept in backdrop-filter. */
export function refractSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  if (brands) return brands.some((b) => /Chromium/i.test(b.brand));
  return /Chrome\//.test(navigator.userAgent) && !/Firefox|FxiOS|CriOS/.test(navigator.userAgent);
}

const GLASS = ".shadow-card.bg-surface, .map-glass.bg-surface";

/** Pointer glow + reflection streak (hover) and a ring ripple (press) on the glass card under the pointer. Returns a stop function. */
export function startGlassFx(): () => void {
  let cur: HTMLElement | null = null;
  let raf = 0;
  let x = 0;
  let target: Element | null = null;
  const canRipple = typeof CSS !== "undefined" && "registerProperty" in CSS;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  const release = () => {
    if (!cur) return;
    cur.style.removeProperty("--mx");
    cur.style.removeProperty("--my");
    cur.style.removeProperty("--px");
    cur = null;
  };
  const frame = () => {
    raf = 0;
    const el = (target?.closest?.(GLASS) as HTMLElement | null) ?? null;
    if (el !== cur) {
      release();
      cur = el;
    }
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${x - r.left}px`);
    el.style.setProperty("--my", `${y - r.top}px`);
    el.style.setProperty("--px", `${((x - r.left) / Math.max(1, r.width)) * 100}%`);
  };
  let y = 0;
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    x = e.clientX;
    y = e.clientY;
    target = e.target as Element | null;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const leave = () => {
    target = null;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const down = (e: PointerEvent) => {
    if (!canRipple || calm.matches || !e.isPrimary || e.button > 0) return;
    const el = (e.target as Element | null)?.closest?.(GLASS) as HTMLElement | null;
    if (!el || typeof el.animate !== "function") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--cx", `${e.clientX - r.left}px`);
    el.style.setProperty("--cy", `${e.clientY - r.top}px`);
    const reach = Math.min(240, Math.max(r.width, r.height) * 0.8);
    el.animate([{ "--rr": "0px", "--ra": 0.6 }, { "--rr": `${reach}px`, "--ra": 0 }] as Keyframe[], {
      duration: 650,
      easing: "cubic-bezier(0.3, 0.5, 0.5, 1)",
    });
  };

  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerdown", down, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  return () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerdown", down);
    document.documentElement.removeEventListener("pointerleave", leave);
    if (raf) cancelAnimationFrame(raf);
    release();
  };
}

/**
 * Adds (once) the SVG filter the refraction uses. Its map is a small picture drawn here, in which the middle does
 * nothing and the rim pushes what is behind it inwards, like the edge of a thick glass lens. The picture is made
 * once and the browser stretches it over each card, so it costs one tiny canvas, not per-frame work in script.
 */
export function ensureRefractFilter() {
  if (document.getElementById("vrc-glass-refract-svg")) return;
  const N = 96;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d");
  if (!g) return;
  const img = g.createImageData(N, N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = ((i + 0.5) / N) * 2 - 1;
      const v = ((j + 0.5) / N) * 2 - 1;
      const k = (j * N + i) * 4;
      img.data[k] = 128 - 127 * Math.sign(u) * Math.pow(Math.abs(u), 4);
      img.data[k + 1] = 128 - 127 * Math.sign(v) * Math.pow(Math.abs(v), 4);
      img.data[k + 2] = 128;
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const svg = `<svg id="vrc-glass-refract-svg" xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true" focusable="false"><filter id="vrc-glass-refract" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feImage href="${c.toDataURL("image/png")}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="36" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
  document.body.insertAdjacentHTML("beforeend", svg);
}
