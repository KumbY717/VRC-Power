"use client";

import { useAccount } from "@/lib/account";
import type { Tab } from "./BottomBar";

/**
 * Faint, sharp-edged shapes behind the screens (no blur filters). Cheap on purpose: it is drawn once and never moves or
 * animates. Turn it off in Settings, and it stays off when the phone asks to save data.
 */

type Shape = "bolt" | "pin" | "calendar" | "chat" | "battery" | "star" | "ring" | "dots" | "wave" | "heart" | "ticket";

const PATHS: Record<Shape, React.ReactNode> = {
  bolt: <path d="M58 8 22 66h30l-8 46 40-62H54z" />,
  pin: (<><path d="M60 10C38 10 22 26 22 47c0 28 38 63 38 63s38-35 38-63C98 26 82 10 60 10z" /><circle cx="60" cy="46" r="13" /></>),
  calendar: (<><rect x="14" y="24" width="92" height="84" rx="14" /><path d="M14 52h92M40 12v22M80 12v22" /><circle cx="42" cy="76" r="4" fill="currentColor" /><circle cx="62" cy="76" r="4" fill="currentColor" /><circle cx="82" cy="76" r="4" fill="currentColor" /></>),
  chat: (<><path d="M20 22h80a10 10 0 0 1 10 10v40a10 10 0 0 1-10 10H54l-22 20V82H20a10 10 0 0 1-10-10V32a10 10 0 0 1 10-10z" /><path d="M32 46h56M32 62h34" /></>),
  battery: (<><rect x="12" y="34" width="88" height="52" rx="12" /><path d="M108 50v20" /><path d="M28 50h30v20H28z" fill="currentColor" /></>),
  star: <path d="m60 12 14 32 34 4-26 22 8 34-30-18-30 18 8-34-26-22 34-4z" />,
  ring: (<><circle cx="60" cy="60" r="46" /><circle cx="60" cy="60" r="26" /></>),
  dots: (<>{[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => <circle key={`${r}${c}`} cx={22 + c * 25} cy={22 + r * 25} r="4.5" fill="currentColor" />))}</>),
  wave: <path d="M6 70c14-26 28-26 42 0s28 26 42 0 18-18 24-10" />,
  heart: <path d="M60 104C24 78 14 58 14 42a22 22 0 0 1 46-6 22 22 0 0 1 46 6c0 16-10 36-46 62z" />,
  ticket: (<><path d="M12 32h96v18a10 10 0 0 0 0 20v18H12V70a10 10 0 0 0 0-20z" /><path d="M78 32v52" strokeDasharray="3 8" /></>),
};

// x, y in %, size in px, tilt, line weight (bigger shapes get a heavier line), opacity
const ITEMS: { s: Shape; x: number; y: number; size: number; rot: number; o: number }[] = [
  { s: "ring", x: 82, y: 10, size: 300, rot: 0, o: 0.1 },
  { s: "bolt", x: 6, y: 18, size: 120, rot: -14, o: 0.09 },
  { s: "calendar", x: 70, y: 38, size: 150, rot: 10, o: 0.08 },
  { s: "chat", x: 12, y: 52, size: 190, rot: -8, o: 0.08 },
  { s: "pin", x: 86, y: 68, size: 110, rot: 12, o: 0.1 },
  { s: "battery", x: 40, y: 82, size: 170, rot: -6, o: 0.07 },
  { s: "star", x: 50, y: 6, size: 70, rot: 18, o: 0.1 },
  { s: "dots", x: 30, y: 30, size: 130, rot: 0, o: 0.07 },
  { s: "wave", x: 60, y: 58, size: 200, rot: -4, o: 0.07 },
  { s: "heart", x: 92, y: 90, size: 90, rot: -12, o: 0.08 },
  { s: "ticket", x: 4, y: 84, size: 130, rot: 8, o: 0.07 },
];

export default function Backdrop(_props: { tab?: Tab }) {
  const { graphics, saveData } = useAccount();
  const saver = typeof navigator !== "undefined" && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  if (!graphics || saveData || saver) return null;
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden text-lime [contain:strict]" aria-hidden="true">
      {/* two soft colour clouds: just gradients, no filters */}
      <div className="absolute -left-1/4 -top-1/4 h-[70%] w-[70%] rounded-full opacity-[0.12]" style={{ background: "radial-gradient(closest-side, currentColor, transparent)" }} />
      <div className="absolute -bottom-1/4 -right-1/4 h-[60%] w-[60%] rounded-full opacity-[0.09]" style={{ background: "radial-gradient(closest-side, currentColor, transparent)" }} />
      {ITEMS.map((it, i) => (
        <div
          key={i}
          className="absolute"
          style={{
            left: `${it.x}%`,
            top: `${it.y}%`,
            width: it.size,
            height: it.size,
            marginLeft: -it.size / 2,
            marginTop: -it.size / 2,
          }}
        >
          <svg viewBox="0 0 120 120" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth={it.size > 160 ? 5 : 3.5} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: it.o, transform: `rotate(${it.rot}deg)` }}>
            {PATHS[it.s]}
          </svg>
        </div>
      ))}
    </div>
  );
}
