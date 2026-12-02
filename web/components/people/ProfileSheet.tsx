"use client";

import { useClosing } from "@/components/shared/Motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Camera, MapPin, MessageCircle, X } from "lucide-react";
import RelationButtons from "./RelationButtons";
import Avatar from "@/components/shared/Avatar";
import { CategoryIcon } from "@/components/events/EventPoster";
import { callApi } from "@/lib/api";
import type { PersonProfileDto } from "@/lib/appTypes";
import { eventDay, eventTime } from "@/lib/eventInfo";
import { ago } from "@/lib/events";
import { usePeople } from "@/lib/people";
import { photoUrl } from "@/lib/social";
import { useNow } from "@/lib/store";

/** Someone's profile card: who they are, how you're connected, their recent memories and (for friends) what they are going to. */
export default function ProfileSheet({
  id,
  onClose: onCloseNow,
  onToast,
  onOpenTarget,
  onMessage,
}: {
  id: string;
  onClose: () => void;
  onToast: (m: string) => void;
  onOpenTarget: (kind: "event" | "place", id: string) => void;
  onMessage: (id: string) => void;
}) {
  const { closing, close: onClose } = useClosing(onCloseNow);
  const people = usePeople();
  const now = useNow(60_000);
  const [data, setData] = useState<PersonProfileDto | null>(null);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await callApi<PersonProfileDto>(`/api/people/profile?id=${encodeURIComponent(id)}`);
    if (r.ok) {
      setData(r.data);
      setError("");
    } else setError(r.message);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load, people.state]); // refreshed whenever a follow or friend button changes something
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    box.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const p = data?.person;
  return (
    <div className={`${closing ? "anim-fade-out" : "anim-fade"} fixed inset-0 z-[88] flex items-end justify-center bg-black/50 p-3 sm:items-center`} onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={p ? `${p.name}'s profile` : "Profile"}
        onClick={(e) => e.stopPropagation()}
        className={`${closing ? "anim-sheet-out" : "anim-sheet"} max-h-[88dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-card outline-none`}
      >
        <div className="flex items-start gap-4">
          {p ? <Avatar id={p.tone} size={64} /> : <span className="h-16 w-16 rounded-full bg-raised" />}
          <div className="min-w-0 flex-1 leading-tight">
            <h2 className="truncate font-heading text-2xl font-bold">{p ? (data?.self ? `${p.name} (you)` : p.name) : error || "Loading…"}</h2>
            {p?.tag && <p className="text-sm font-semibold text-muted">@{p.tag}</p>}
            {data?.followsYou && !data.self && <span className="mt-1 inline-block rounded-full bg-raised px-2 py-0.5 text-[11px] font-bold text-muted">Follows you</span>}
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-muted hover:text-fg"><X size={18} /></button>
        </div>

        {data && (
          <>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {([["Friends", data.counts.friends], ["Followers", data.counts.followers], ["Following", data.counts.following]] as const).map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-raised/70 p-2.5">
                  <dd className="font-heading text-xl font-bold">{v}</dd>
                  <dt className="text-xs font-semibold text-muted">{k}</dt>
                </div>
              ))}
            </dl>

            <RelationButtons id={id} onToast={onToast} />
            {data.friend && !data.self && (
              <button onClick={() => onMessage(id)} className="flex w-full items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105"><MessageCircle size={16} /> Message</button>
            )}
            {data.friend && !people.state?.friends.find((f) => f.id === id)?.kin && (
              <button onClick={() => void people.unfriend(id).then((r) => onToast(r.ok ? "Removed from your friends." : r.reason))} className="text-xs font-semibold text-muted underline">
                Unfriend
              </button>
            )}

            {data.plans.length > 0 && (
              <section aria-label="Going to">
                <h3 className="mb-2 flex items-center gap-2 font-heading text-base font-bold"><CalendarDays size={16} className="text-lime" /> Going to</h3>
                <ul className="space-y-2">
                  {data.plans.map((e) => (
                    <li key={e.id}>
                      <button onClick={() => onOpenTarget("event", e.id)} className="flex w-full items-center gap-3 rounded-2xl bg-raised/70 px-3 py-2.5 text-left hover:bg-raised">
                        <CategoryIcon category={e.category} size={18} className="shrink-0 text-lime" />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-sm font-bold">{e.title}</span>
                          <span className="block truncate text-xs text-muted">{eventDay(e.startsAt)}, {eventTime(e.startsAt)} · {e.venue}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="Memories">
              <h3 className="mb-2 flex items-center gap-2 font-heading text-base font-bold"><Camera size={16} className="text-lime" /> Memories</h3>
              {data.memories.length === 0 ? (
                <p className="rounded-2xl bg-raised/60 p-4 text-center text-sm text-muted">{data.self ? "You haven't shared any memories yet." : "No memories shared yet."}</p>
              ) : (
                <ul className="grid grid-cols-3 gap-2">
                  {data.memories.map((m) => (
                    <li key={m.id}>
                      <button onClick={() => onOpenTarget(m.kind, m.targetId)} aria-label={`${m.title}, ${ago(m.at, now)}. Open`} className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-raised text-left">
                        {m.photos > 0 ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={photoUrl(m.id, 0)} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <span className="grid h-full w-full place-items-center bg-gradient-to-br from-lime/25 to-sky/25 p-2 text-center text-[11px] font-bold leading-tight"><span className="line-clamp-4">{m.text}</span></span>
                        )}
                        <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1 pt-4 text-[10px] font-bold text-white"><MapPin size={10} /><span className="truncate">{m.title}</span></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
