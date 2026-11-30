"use client";

import { Timer } from "lucide-react";
import { fmtClock } from "@/lib/format";
import { useApp, useNow } from "@/lib/store";

/** A small running clock for the top bar of the map while a power bank is out. Tap it to open the rental. */
export default function RentalTimerChip({ onOpen }: { onOpen: () => void }) {
  const { rental } = useApp();
  const now = useNow(1000);
  if (!rental) return null;
  const time = fmtClock(Math.max(0, now - rental.startedAt));
  return (
    <button
      onClick={onOpen}
      aria-label={`Power bank rental running for ${time}. Open rental`}
      className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-lime px-3 py-2 text-ink shadow-card hover:brightness-105"
    >
      <Timer size={16} aria-hidden="true" />
      <span className="font-heading text-base font-bold tabular-nums leading-none">{time}</span>
    </button>
  );
}
