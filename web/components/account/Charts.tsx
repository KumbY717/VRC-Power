"use client";

import { cn } from "@/lib/cn";

/** Small, dependency-free charts for the Overview. They use the app's colours and grow in when they appear. */

/** One bar per item. The last bar (today) is solid; a tap or hover on a bar shows its value. */
export function Bars({
  data,
  format,
  label,
}: {
  data: { label: string; short: string; value: number; today?: boolean }[];
  format: (n: number) => string;
  label: string;
}) {
  const max = Math.max(...data.map((d) => d.value), 0.0001);
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div role="img" aria-label={`${label}: ${format(total)} in total`}>
      <div className="flex h-28 items-end gap-1.5">
        {data.map((d, i) => (
          <div key={i} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${d.label}: ${format(d.value)}`}>
            <span
              className={cn("bar-grow block w-full rounded-t-lg", d.today ? "bg-lime" : "bg-lime/40", d.value === 0 && "!h-[3px] rounded-full bg-line")}
              style={{ height: d.value === 0 ? undefined : `${Math.max(8, (d.value / max) * 100)}%`, ["--i" as string]: i }}
            />
            {d.value > 0 && (
              <span className="pointer-events-none absolute -top-5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-fg px-1.5 py-0.5 text-[10px] font-bold text-bg opacity-0 transition-opacity group-hover:opacity-100">
                {format(d.value)}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5" aria-hidden="true">
        {data.map((d, i) => (
          <span key={i} className={cn("min-w-0 flex-1 text-center text-[10px] font-semibold", d.today ? "text-fg" : "text-muted")}>
            {d.short}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A line with a soft fill underneath, for how something changed over time. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const W = 300;
  const H = 80;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 6 - ((v - min) / span) * (H - 16)] as const);
  // smooth the line a little (midpoints), so it reads as a curve and not a zig-zag
  const line = pts.reduce((d, [x, y], i) => {
    if (i === 0) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const [px, py] = pts[i - 1];
    const mx = (px + x) / 2;
    return `${d} C${mx.toFixed(1)} ${py.toFixed(1)} ${mx.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }, "");
  const area = `${line} L${W} ${H} L0 ${H} Z`;
  const last = pts[pts.length - 1];
  return (
    <div className="relative" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-24 w-full overflow-visible text-lime">
        <defs>
          <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#spark-fill)" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="line-draw" pathLength={1} />
      </svg>
      <span
        className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-lime"
        style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 100}%` }}
        aria-hidden="true"
      />
    </div>
  );
}

/** One bar split into coloured parts, with a legend under it. Parts with nothing in them are left out. */
export function SplitBar({ parts, format }: { parts: { label: string; value: number; tone: string }[]; format: (n: number) => string }) {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((a, p) => a + p.value, 0);
  if (total <= 0) return null;
  return (
    <div>
      <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={shown.map((p) => `${p.label} ${format(p.value)}`).join(", ")}>
        {shown.map((p) => (
          <span key={p.label} className={cn("h-full first:rounded-l-full last:rounded-r-full", p.tone)} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2.5 space-y-1.5">
        {shown.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-sm">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", p.tone)} />
            <span className="min-w-0 flex-1 truncate text-muted">{p.label}</span>
            <span className="font-bold tabular-nums">{format(p.value)}</span>
            <span className="w-10 text-right text-xs font-semibold tabular-nums text-muted">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
