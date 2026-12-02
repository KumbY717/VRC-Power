"use client";

import { useState } from "react";
import { Check, Clock, UserCheck, UserPlus, Users } from "lucide-react";
import { usePeople } from "@/lib/people";
import { cn } from "@/lib/cn";

/**
 * Follow and friend buttons for one person, in whatever state they are in: Follow / Following, and
 * Add friend / Requested / Accept (or Decline) / Friends. Shows nothing for yourself.
 */
export default function RelationButtons({ id, onToast, className }: { id: string; onToast: (m: string) => void; className?: string }) {
  const p = usePeople();
  const r = p.relation(id);
  const [busy, setBusy] = useState(false);
  if (r.self) return null;

  async function run(f: () => Promise<{ ok: true; note?: string } | { ok: false; reason: string }>, done?: string) {
    if (busy) return;
    setBusy(true);
    const res = await f();
    setBusy(false);
    if (!res.ok) onToast(res.reason);
    else if (res.note || done) onToast(res.note ?? done ?? "");
  }

  const base = "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-60";
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <button
        onClick={() => void run(() => p.follow(id, !r.following))}
        disabled={busy}
        aria-pressed={r.following}
        className={cn(base, r.following ? "border-2 border-line text-fg hover:border-lime" : "bg-lime text-ink hover:brightness-105")}
      >
        {r.following ? <><UserCheck size={16} /> Following</> : <><UserPlus size={16} /> Follow</>}
      </button>

      {r.friend ? (
        <span className={cn(base, "border-2 border-lime/60 text-lime")}><Users size={16} /> Friends</span>
      ) : r.received ? (
        <>
          <button onClick={() => void run(() => p.respond(id, true), "You're friends now.")} disabled={busy} className={cn(base, "bg-lime text-ink hover:brightness-105")}><Check size={16} strokeWidth={3} /> Accept</button>
          <button onClick={() => void run(() => p.respond(id, false))} disabled={busy} className={cn(base, "border-2 border-line hover:border-lime")}>Decline</button>
        </>
      ) : r.sent ? (
        <button onClick={() => void run(() => p.unfriend(id), "Request taken back.")} disabled={busy} className={cn(base, "border-2 border-line text-muted hover:border-lime")}><Clock size={16} /> Requested</button>
      ) : (
        <button onClick={() => void run(() => p.addFriend({ id }))} disabled={busy} className={cn(base, "border-2 border-lime text-lime hover:bg-lime/10")}><UserPlus size={16} /> Add friend</button>
      )}
    </div>
  );
}
