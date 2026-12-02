"use client";

import { useClosing } from "@/components/shared/Motion";
import { useEffect, useRef, useState } from "react";
import { Crosshair, MapPin, Trash2, Users, X } from "lucide-react";
import LocationPicker from "@/components/map/LocationPicker";
import { CategoryIcon } from "./EventPoster";
import type { EventCategory, EventDto } from "@/lib/appTypes";
import { CATEGORIES } from "@/lib/eventInfo";
import { useEvents } from "@/lib/events";
import { useLocation } from "@/lib/location";
import { usePeople } from "@/lib/people";
import { usePlaces } from "@/lib/places";
import { cn } from "@/lib/cn";

const OFF = 2 * 3_600_000;
const HOUR = 3_600_000;
/** the value of a datetime-local box for a moment, read as Harare time */
const toField = (ms: number) => new Date(ms + OFF).toISOString().slice(0, 16);
/** a datetime-local value back to a moment, read as Harare time (NaN when empty) */
const fromField = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - OFF : NaN;
};

type Pin = { kind: "none" } | { kind: "keep"; lat: number; lng: number } | { kind: "here" } | { kind: "place"; id: string } | { kind: "map"; lat: number | null; lng: number | null };
type Visibility = "private" | "friends" | "family";

/**
 * Add one of your own events to the calendar, or change one. Only you see it unless you choose to share it with
 * friends. It never shows on the map or in the public list.
 */
export default function EventComposer({
  event,
  day,
  defaultVisibility,
  onClose: onCloseNow,
  onDone,
  onToast,
}: {
  /** one of your own events to change; leave out to add a new one */
  event?: EventDto;
  /** the first moment of the day the calendar had selected, to start from */
  day?: number;
  /** who can see a new event to begin with */
  defaultVisibility?: Visibility;
  onClose: () => void;
  onDone: (id: string, deleted: boolean) => void;
  onToast: (m: string) => void;
}) {
  const { closing, close: onClose } = useClosing(onCloseNow);
  const { savePersonal, deletePersonal, now } = useEvents();
  const { places } = usePlaces();
  const { pos } = useLocation();
  const people = usePeople();
  const friendCount = people.state?.friends.length ?? 0;
  const inFamily = !!people.family?.family;
  const familyCount = Math.max(0, (people.family?.family?.members.filter((m) => m.status === "active").length ?? 1) - 1);

  const first = (() => {
    if (event) return event.startsAt;
    const next = Math.ceil((now + HOUR) / HOUR) * HOUR;
    if (!day) return next;
    const evening = day + 18 * HOUR;
    return evening > now ? evening : next;
  })();
  const [title, setTitle] = useState(event?.title ?? "");
  const [category, setCategory] = useState<EventCategory>(event?.category ?? "other");
  const [start, setStart] = useState(toField(first));
  const [end, setEnd] = useState(toField(event ? event.endsAt : first + 2 * HOUR));
  const [venue, setVenue] = useState(event && event.venue !== "Anywhere" ? event.venue : "");
  const [pin, setPin] = useState<Pin>(event && (event.lat !== 0 || event.lng !== 0) ? { kind: "keep", lat: event.lat, lng: event.lng } : { kind: "none" });
  const [note, setNote] = useState(event?.description ?? "");
  const [visibility, setVisibility] = useState<Visibility>(event?.personal?.visibility ?? defaultVisibility ?? "private");
  const [tell, setTell] = useState(!event);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    box.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** moving the start moves the end with it, so the length stays the same */
  function changeStart(v: string) {
    const was = fromField(start);
    const to = fromField(v);
    setStart(v);
    if (Number.isFinite(was) && Number.isFinite(to)) {
      const len = Math.max(HOUR / 2, fromField(end) - was);
      setEnd(toField(to + (Number.isFinite(len) ? len : 2 * HOUR)));
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const startsAt = fromField(start);
    const endsAt = fromField(end);
    if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) return setError("Choose when it starts and when it ends.");
    if (endsAt <= startsAt) return setError("It has to end after it starts.");
    let lat = 0;
    let lng = 0;
    let venueName = venue.trim();
    if (pin.kind === "keep") ({ lat, lng } = pin);
    else if (pin.kind === "here" && pos) ({ lat, lng } = pos);
    else if (pin.kind === "map" && pin.lat !== null && pin.lng !== null) ({ lat, lng } = pin);
    else if (pin.kind === "place") {
      const p = places.find((x) => x.id === pin.id);
      if (p) {
        lat = p.lat;
        lng = p.lng;
        if (!venueName) venueName = p.name;
      }
    }
    setBusy(true);
    setError("");
    const r = await savePersonal({
      id: event?.id,
      title: title.trim(),
      category,
      venue: venueName,
      lat,
      lng,
      startsAt,
      endsAt,
      note: note.trim(),
      visibility,
      notifyFriends: visibility !== "private" && tell && (visibility === "family" ? familyCount : friendCount) > 0,
    });
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    onToast(event ? "Saved" : visibility === "friends" ? "Added, and shared with your friends" : visibility === "family" ? "Added, and shared with your family" : "Added to your calendar");
    onDone(r.id, false);
  }

  async function remove() {
    if (!event || busy) return;
    setBusy(true);
    const r = await deletePersonal(event.id);
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    onToast("Event deleted");
    onDone(event.id, true);
  }

  const field = "w-full rounded-2xl border-2 border-line bg-bg px-4 py-3 text-sm outline-none focus:border-lime";
  const label = "mb-1 block text-xs font-bold uppercase tracking-wider text-muted";
  return (
    <div className={`${closing ? "anim-fade-out" : "anim-fade"} fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-3 sm:items-center`} onClick={onClose}>
      <form
        ref={box as unknown as React.RefObject<HTMLFormElement>}
        tabIndex={-1}
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={event ? "Change your event" : "Add your own event"}
        className={`${closing ? "anim-sheet-out" : "anim-sheet"} max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-card outline-none`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-2xl font-bold">{event ? "Change your event" : "Add your own event"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-raised text-muted hover:text-fg"><X size={18} /></button>
        </div>

        <div>
          <label htmlFor="pe-title" className={label}>What is it?</label>
          <input id="pe-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Birthday braai, study group, road trip…" className={field} autoFocus />
        </div>

        <fieldset>
          <legend className={label}>Type</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button key={c.id} type="button" onClick={() => setCategory(c.id)} aria-pressed={category === c.id} className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-bold", category === c.id ? "border-lime bg-lime text-ink" : "border-line hover:border-lime")}>
                <CategoryIcon category={c.id} size={13} /> {c.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="pe-start" className={label}>Starts</label>
            <input id="pe-start" type="datetime-local" value={start} onChange={(e) => changeStart(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="pe-end" className={label}>Ends</label>
            <input id="pe-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} min={start} className={field} />
          </div>
        </div>
        <p className="-mt-2 text-xs text-muted">Times are Harare time. Pick a later end date for an event that runs over several days.</p>

        <div>
          <label htmlFor="pe-venue" className={label}>Where (optional)</label>
          <input id="pe-venue" value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={80} placeholder="Name of the place" className={field} />
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold" role="group" aria-label="Put it on the map">
            {pin.kind === "keep" && <button type="button" onClick={() => setPin({ kind: "keep", lat: pin.lat, lng: pin.lng })} aria-pressed className="inline-flex items-center gap-1.5 rounded-full border-2 border-lime bg-lime px-3 py-1.5 text-ink"><MapPin size={13} /> Keep the saved pin</button>}
            <button type="button" onClick={() => setPin({ kind: "none" })} aria-pressed={pin.kind === "none"} className={cn("rounded-full border-2 px-3 py-1.5", pin.kind === "none" ? "border-lime bg-lime text-ink" : "border-line hover:border-lime")}>No pin</button>
            <button type="button" onClick={() => setPin(pin.kind === "map" ? pin : { kind: "map", lat: pos?.lat ?? null, lng: pos?.lng ?? null })} aria-pressed={pin.kind === "map"} className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5", pin.kind === "map" ? "border-lime bg-lime text-ink" : "border-line hover:border-lime")}><Crosshair size={13} /> Choose on the map</button>
            {pos && <button type="button" onClick={() => setPin({ kind: "here" })} aria-pressed={pin.kind === "here"} className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5", pin.kind === "here" ? "border-lime bg-lime text-ink" : "border-line hover:border-lime")}><MapPin size={13} /> Where I am now</button>}
          </div>
          {pin.kind === "map" && (
            <div className="mt-3 space-y-2">
              <LocationPicker failedText="The map couldn't load. Pick a place from the list, or use where you are now." lat={pin.lat} lng={pin.lng} onMove={(lat, lng) => setPin({ kind: "map", lat, lng })} />
              <p className="text-xs text-muted">Move the map until the pin is on the spot. {pin.lat === null ? "Nothing is pinned until you move it." : "Pinned."}</p>
            </div>
          )}
          {places.length > 0 && (
            <select
              aria-label="Or pick a place to go to"
              value={pin.kind === "place" ? pin.id : ""}
              onChange={(e) => (e.target.value ? setPin({ kind: "place", id: e.target.value }) : setPin({ kind: "none" }))}
              className={cn(field, "mt-2 py-2.5")}
            >
              <option value="">Or pick a place to go to…</option>
              {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
        </div>

        <div>
          <label htmlFor="pe-note" className={label}>Note (optional)</label>
          <textarea id="pe-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} rows={3} placeholder="What to bring, who's coming, the plan…" className={cn(field, "resize-none")} />
        </div>

        <fieldset>
          <legend className={label}>Who can see it</legend>
          <div className={cn("grid gap-2", inFamily || visibility === "family" ? "grid-cols-3" : "grid-cols-2")} role="radiogroup">
            {([["private", "Only me", "Just on your calendar"], ["friends", "My friends", "Friends see it and can say they're going"], ...(inFamily || visibility === "family" ? [["family", "My family", "Only your family sees it"]] : [])] as [Visibility, string, string][]).map(([v, t, d]) => (
              <button key={v} type="button" role="radio" aria-checked={visibility === v} onClick={() => setVisibility(v)} className={cn("rounded-2xl border-2 p-3 text-left", visibility === v ? "border-lime bg-lime/10" : "border-line hover:border-lime")}>
                <span className="flex items-center gap-1 text-sm font-bold">{v === "family" && <Users size={13} />}{t}</span>
                <span className="block text-xs text-muted">{d}</span>
              </button>
            ))}
          </div>
          {visibility !== "private" && (() => {
            const n = visibility === "family" ? familyCount : friendCount;
            const who = visibility === "family" ? "family member" : "friend";
            return n > 0 ? (
              <label className="mt-2 flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} className="h-4 w-4 accent-lime" />
                Tell my {n} {who}{n === 1 ? "" : "s"} now
              </label>
            ) : (
              <button type="button" onClick={() => (visibility === "family" ? people.openFamily() : people.openFriends())} className="mt-2 text-sm font-semibold text-lime underline">
                {visibility === "family" ? "No one else is in your family yet. Invite someone to share this." : "You have no friends on VRC yet. Add some to share this."}
              </button>
            );
          })()}
        </fieldset>

        {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}

        <div className="flex gap-2">
          {event && (
            confirmDelete ? (
              <button type="button" onClick={() => void remove()} disabled={busy} className="flex items-center gap-2 rounded-full bg-bad px-4 py-3 text-sm font-bold text-ink"><Trash2 size={16} /> Really delete</button>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} aria-label="Delete this event" className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-line text-bad hover:border-bad"><Trash2 size={18} /></button>
            )
          )}
          <button disabled={busy} className="flex-1 rounded-full bg-lime py-3 text-base font-bold text-ink hover:brightness-105 disabled:opacity-60">{busy ? "Saving…" : event ? "Save changes" : "Add to my calendar"}</button>
        </div>
      </form>
    </div>
  );
}
