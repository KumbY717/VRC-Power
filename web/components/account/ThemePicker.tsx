"use client";

import { Check, Moon, Sun } from "lucide-react";
import { Style, Theme, useAccount } from "@/lib/account";
import { cn } from "@/lib/cn";

type Look = { bg: string; card: string; accent: string; ink: string; text: string };
const STYLES: { id: Style; name: string; blurb: string; light: Look; dark: Look }[] = [
  {
    id: "deep",
    name: "Deep",
    blurb: "Sleek, with soft gradients and an emerald glow.",
    light: { bg: "#e4ebee", card: "#ffffff", accent: "#22d67f", ink: "#08130f", text: "#08130f" },
    dark: { bg: "#04070a", card: "#101a1e", accent: "#3df28a", ink: "#04120a", text: "#f2f7f5" },
  },
  {
    id: "joy",
    name: "Joy",
    blurb: "Playful olive and lime.",
    light: { bg: "#e4e8d4", card: "#ffffff", accent: "#a9de4b", ink: "#10170a", text: "#10150c" },
    dark: { bg: "#060706", card: "#1f231d", accent: "#bdeb6c", ink: "#0b0d0a", text: "#f8faf2" },
  },
  {
    id: "vrc",
    name: "VRC",
    blurb: "The logo's navy and gold, with a polished-metal finish.",
    light: { bg: "#dde3ec", card: "#ffffff", accent: "#f0aa50", ink: "#0c1a33", text: "#0b1730" },
    dark: { bg: "#050a14", card: "#111c30", accent: "#f0aa50", ink: "#0c1526", text: "#f2f5fb" },
  },
  {
    id: "glass",
    name: "Glass",
    blurb: "Frosted, see-through surfaces with a pale sky accent.",
    light: { bg: "#eaf1fb", card: "#ffffffb8", accent: "#9dd4ff", ink: "#04142a", text: "#0a1530" },
    dark: { bg: "#0a101c", card: "#1a2133b0", accent: "#a8dbff", ink: "#06142a", text: "#f4f7fd" },
  },
];

/** A tiny picture of the look: a screen, a card with a line of text, and an accent button. */
function Mini({ look, glass }: { look: Look; glass: boolean }) {
  return (
    <span
      className="relative block h-20 w-full overflow-hidden rounded-2xl"
      style={{ background: glass ? `radial-gradient(60% 90% at 15% 0%, #7fc0ff66, transparent 70%), radial-gradient(60% 90% at 100% 20%, #c8a8ff55, transparent 70%), ${look.bg}` : look.bg }}
      aria-hidden="true"
    >
      <span className="absolute inset-x-2.5 top-2.5 block rounded-xl p-2" style={{ background: look.card, backdropFilter: glass ? "blur(6px)" : undefined, boxShadow: glass ? "inset 0 1px 0 #ffffff66" : "0 1px 2px #0003" }}>
        <span className="block h-1.5 w-12 rounded-full" style={{ background: look.text, opacity: 0.85 }} />
        <span className="mt-1.5 block h-1.5 w-20 rounded-full" style={{ background: look.text, opacity: 0.35 }} />
      </span>
      <span className="absolute bottom-2 right-2.5 block h-5 w-14 rounded-full" style={{ background: look.accent }}>
        <span className="mx-auto mt-[7px] block h-1.5 w-7 rounded-full" style={{ background: look.ink, opacity: 0.8 }} />
      </span>
    </span>
  );
}

/**
 * Shown once, the first time someone signs in on this browser: pick how VRC Power looks. Choosing a card changes the whole app
 * behind it straight away, so they see it before they confirm. Everything can be changed later in Settings.
 */
export default function ThemePicker() {
  const a = useAccount();
  const mode: Theme = a.theme;
  return (
    <div className="anim-fade fixed inset-0 z-[85] flex items-end justify-center bg-black/55 p-3 sm:items-center" role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="look-h" className="anim-sheet max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-card">
        <div>
          <h2 id="look-h" className="font-heading text-2xl font-bold">Choose your look</h2>
          <p className="text-sm text-muted">Pick a style for VRC Power. You&apos;ll see it change as you tap. You can switch any time in Account → Settings.</p>
        </div>

        <div role="radiogroup" aria-label="Light or dark" className="grid grid-cols-2 gap-1 rounded-full bg-raised p-1 text-sm font-bold">
          {([["light", "Light", Sun], ["dark", "Dark", Moon]] as const).map(([id, label, Icon]) => (
            <button key={id} role="radio" aria-checked={mode === id} onClick={() => a.set({ theme: id })} className={cn("flex items-center justify-center gap-2 rounded-full py-2.5", mode === id ? "bg-lime text-ink" : "text-muted")}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        <div role="radiogroup" aria-label="Style" className="grid grid-cols-2 gap-3">
          {STYLES.map((s) => {
            const on = a.style === s.id;
            return (
              <button
                key={s.id}
                role="radio"
                aria-checked={on}
                onClick={() => a.set({ style: s.id })}
                className={cn("space-y-2 rounded-3xl border-2 p-2 text-left", on ? "border-lime bg-lime/10" : "border-line")}
              >
                <Mini look={s[mode]} glass={s.id === "glass"} />
                <span className="flex items-center justify-between gap-2 px-1">
                  <span className="font-heading text-base font-bold">{s.name}</span>
                  {on && <Check size={18} strokeWidth={3} className="text-lime" />}
                </span>
                <span className="block px-1 pb-1 text-xs leading-snug text-muted">{s.blurb}</span>
              </button>
            );
          })}
        </div>

        <button onClick={() => a.set({ themePicked: true })} className="w-full rounded-full bg-lime py-3.5 text-base font-bold text-ink">
          Continue
        </button>
      </div>
    </div>
  );
}
