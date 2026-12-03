"use client";

import { FEATURES } from "@/lib/features";
import { useClosing } from "@/components/shared/Motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Camera, Gift, Image as ImageIcon, MapPin, Search, X, Zap } from "lucide-react";
import { CategoryIcon } from "@/components/events/EventPoster";
import { PlaceCategoryIcon } from "@/components/places/PlaceCover";
import { callApi } from "@/lib/api";
import type { EventCategory, PersonProfileDto, PlaceCategory } from "@/lib/appTypes";
import { eventDay, eventTime } from "@/lib/eventInfo";
import { useEvents } from "@/lib/events";
import { usePlaces } from "@/lib/places";
import { useApp } from "@/lib/store";
import { usePeople } from "@/lib/people";
import { cn } from "@/lib/cn";

export type Attach = "photo" | "moment" | "credits" | "event" | "place" | "station";

function Sheet({ title, onClose: onCloseNow, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { closing, close: onClose } = useClosing(onCloseNow);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    box.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={`${closing ? "anim-fade-out" : "anim-fade"} fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-3 sm:items-center`} onClick={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className={`${closing ? "anim-sheet-out" : "anim-sheet"} flex max-h-[85dvh] w-full max-w-md flex-col rounded-3xl border border-line bg-surface p-5 shadow-card outline-none`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-raised text-muted hover:text-fg"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** What to send: the six things a chat can carry besides words. */
export function AttachMenu({ onPick, onClose, canSendCredits }: { onPick: (a: Attach) => void; onClose: () => void; canSendCredits: boolean }) {
  const items: { id: Attach; label: string; Icon: React.ComponentType<{ size?: number }>; hide?: boolean }[] = [
    { id: "photo", label: "Picture", Icon: Camera },
    { id: "moment", label: "My moment", Icon: ImageIcon },
    { id: "credits", label: "Credits", Icon: Gift, hide: !canSendCredits },
    { id: "event", label: "Event", Icon: Calendar },
    { id: "place", label: "Place", Icon: MapPin },
    { id: "station", label: "Power banks", Icon: Zap, hide: !FEATURES.powerBanks },
  ];
  return (
    <Sheet title="Send something" onClose={onClose}>
      <ul className="grid grid-cols-3 gap-2">
        {items.filter((i) => !i.hide).map(({ id, label, Icon }) => (
          <li key={id}>
            <button onClick={() => onPick(id)} className="flex w-full flex-col items-center gap-2 rounded-2xl bg-raised/70 px-2 py-4 text-xs font-bold hover:bg-raised">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-lime text-ink"><Icon size={20} /></span>
              {label}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

type Item = { id: string; title: string; sub: string; icon: React.ReactNode };

function PickList({ title, items, empty, onPick, onClose }: { title: string; items: Item[]; empty: string; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => items.filter((i) => `${i.title} ${i.sub}`.toLowerCase().includes(q.trim().toLowerCase())), [items, q]);
  return (
    <Sheet title={title} onClose={onClose}>
      {items.length > 6 && (
        <label className="mb-3 flex items-center gap-2 rounded-full border-2 border-line bg-bg px-4 focus-within:border-lime">
          <Search size={16} className="shrink-0 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search" className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none" />
        </label>
      )}
      <ul className="-mx-1 min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1">
        {shown.length === 0 && <li className="rounded-2xl bg-raised/60 p-5 text-center text-sm text-muted">{empty}</li>}
        {shown.map((i) => (
          <li key={i.id}>
            <button onClick={() => onPick(i.id)} className="flex w-full items-center gap-3 rounded-2xl bg-raised/60 px-3 py-2.5 text-left hover:bg-raised">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lime text-ink">{i.icon}</span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-bold">{i.title}</span>
                <span className="block truncate text-xs text-muted">{i.sub}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function EventPicker({ family, onPick, onClose }: { family: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const { calendar, now } = useEvents();
  const items = useMemo(
    () =>
      calendar
        .filter((e) => e.endsAt > now && (!e.personal || (e.personal.visibility !== "private" && (family || e.personal.visibility !== "family"))))
        .sort((a, b) => a.startsAt - b.startsAt)
        .map((e) => ({ id: e.id, title: e.title, sub: `${eventDay(e.startsAt)}, ${eventTime(e.startsAt)}${e.personal ? " · plan" : ""}`, icon: <CategoryIcon category={e.category as EventCategory} size={18} /> })),
    [calendar, now, family]
  );
  return <PickList title="Share an event" items={items} empty="No upcoming events to share. Plans that are only for you can't be shared." onPick={onPick} onClose={onClose} />;
}

export function PlacePicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const { places } = usePlaces();
  const items = places.map((p) => ({ id: p.id, title: p.name, sub: p.address || p.summary, icon: <PlaceCategoryIcon category={p.category as PlaceCategory} size={18} /> }));
  return <PickList title="Share a place" items={items} empty="No places to share yet." onPick={onPick} onClose={onClose} />;
}

export function StationPicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const { stations } = useApp();
  const items = [...stations]
    .sort((a, b) => (a.distanceM ?? 1e9) - (b.distanceM ?? 1e9))
    .map((s) => ({ id: s.id, title: s.name, sub: s.venue || s.address, icon: <Zap size={18} fill="currentColor" /> }));
  return <PickList title="Share a power bank station" items={items} empty="No stations to share." onPick={onPick} onClose={onClose} />;
}

/** The person's own memories, to send one as a moment. */
export function MomentPicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const people = usePeople();
  const me = people.state?.me.id;
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    if (!me) return;
    let alive = true;
    void callApi<PersonProfileDto>(`/api/people/profile?id=${encodeURIComponent(me)}`).then((r) => {
      if (!alive) return;
      setItems(r.ok ? r.data.memories.map((m) => ({ id: m.id, title: m.text || "Memory", sub: m.title, icon: <ImageIcon size={18} /> })) : []);
    });
    return () => {
      alive = false;
    };
  }, [me]);
  if (!items) return <Sheet title="Share one of your moments" onClose={onClose}><p className="p-4 text-center text-sm text-muted">Loading…</p></Sheet>;
  return <PickList title="Share one of your moments" items={items} empty="You haven't posted any memories yet. Share one at a place or event first." onPick={onPick} onClose={onClose} />;
}

/** Send credits: only cash credits you bought can be passed on. */
export function CreditsSheet({ name, onSend, onClose }: { name: string; onSend: (amount: number, note: string) => Promise<string | null>; onClose: () => void }) {
  const { cash, balance } = useApp();
  const [amount, setAmount] = useState("2");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const n = Number(amount);
  const valid = Number.isFinite(n) && n >= 0.5 && n <= 50 && Math.round(n * 100) / 100 === n;
  const tooMuch = valid && n > cash;
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || tooMuch || busy) return;
    setBusy(true);
    const err = await onSend(n, note.trim());
    setBusy(false);
    if (err) setError(err);
  }
  return (
    <Sheet title={`Send credits to ${name}`} onClose={onClose}>
      <form onSubmit={go} className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick amounts">
          {[1, 2, 5, 10, 20].map((v) => (
            <button key={v} type="button" onClick={() => { setAmount(String(v)); setError(""); }} aria-pressed={Number(amount) === v} className={cn("rounded-full border-2 px-4 py-2 text-sm font-bold", Number(amount) === v ? "border-lime bg-lime text-ink" : "border-line hover:border-lime")}>${v}</button>
          ))}
        </div>
        <div>
          <label htmlFor="cr-amount" className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">Amount (USD)</label>
          <input id="cr-amount" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} className="w-full rounded-2xl border-2 border-line bg-bg px-4 py-3 text-lg font-bold outline-none focus:border-lime" />
        </div>
        <div>
          <label htmlFor="cr-note" className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">Note (optional)</label>
          <input id="cr-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="For lunch, thanks for the charge…" className="w-full rounded-2xl border-2 border-line bg-bg px-4 py-3 text-sm outline-none focus:border-lime" />
        </div>
        <p className="text-xs text-muted">
          You have <span className="font-bold text-fg">${cash.toFixed(2)}</span> in cash credits you can send{balance > cash ? `, plus $${(balance - cash).toFixed(2)} in promo credits that can't be passed on` : ""}. Sending is instant and can't be undone. Limits: $0.50 to $50 at a time, $100 a day.
        </p>
        {tooMuch && <p role="alert" className="text-sm font-semibold text-bad">You only have ${cash.toFixed(2)} in cash credits to send.</p>}
        {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
        <button disabled={!valid || tooMuch || busy} className="w-full rounded-full bg-lime py-3.5 text-base font-bold text-ink hover:brightness-105 disabled:opacity-50">{busy ? "Sending…" : valid ? `Send $${n.toFixed(2)}` : "Choose an amount"}</button>
      </form>
    </Sheet>
  );
}
