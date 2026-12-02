"use client";

import { useRef, useState } from "react";
import { ImagePlus, Megaphone, Pencil, Trash2 } from "lucide-react";
import EventPoster from "@/components/events/EventPoster";
import LocationPicker from "@/components/map/LocationPicker";
import { Card, Chip, ConfirmModal, Drawer, btnGhost, btnPrimary, fieldCls } from "./ui";
import { useAdmin } from "@/lib/admin";
import type { AdminEventDto, EventCategory } from "@/lib/appTypes";
import { cn } from "@/lib/cn";
import { CATEGORIES, categoryLabel, phase, posterUrl, whenLong } from "@/lib/eventInfo";
import { posterToJpeg } from "@/lib/photo";

/** "2026-12-05T18:00" in the browser's own clock, for the date pickers. */
const toInput = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};
const fromInput = (v: string) => (v ? new Date(v).getTime() : NaN);

function EventForm({ event, onClose, onToast }: { event: AdminEventDto | null; onClose: () => void; onToast: (m: string) => void }) {
  const { stations, saveEvent, setEventPoster } = useAdmin();
  const editing = event !== null;
  const tomorrow6pm = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(18, 0, 0, 0);
    return d.getTime();
  })();
  const [title, setTitle] = useState(event?.title ?? "");
  const [category, setCategory] = useState<EventCategory>(event?.category ?? "other");
  const [venue, setVenue] = useState(event?.venue ?? "");
  const [address, setAddress] = useState(event?.address ?? "");
  const [summary, setSummary] = useState(event?.summary ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [price, setPrice] = useState(event?.price ?? "");
  const [sponsor, setSponsor] = useState(event?.sponsor ?? "");
  const [link, setLink] = useState(event?.link ?? "");
  const [starts, setStarts] = useState(toInput(event?.startsAt ?? tomorrow6pm));
  const [ends, setEnds] = useState(toInput(event?.endsAt ?? tomorrow6pm + 4 * 3_600_000));
  const [latText, setLatText] = useState(event ? String(event.lat) : "");
  const [lngText, setLngText] = useState(event ? String(event.lng) : "");
  const [stationIds, setStationIds] = useState<string[]>(event?.stationIds ?? []);
  const [promoted, setPromoted] = useState(event?.promoted ?? false);
  const [hidden, setHidden] = useState(event?.status === "hidden");
  const [notify, setNotify] = useState(!editing);
  const [poster, setPoster] = useState<{ blob: Blob; url: string } | null>(null);
  const [removePoster, setRemovePoster] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const lat = latText.trim() === "" ? NaN : Number(latText);
  const lng = lngText.trim() === "" ? NaN : Number(lngText);
  const have = Number.isFinite(lat) && Number.isFinite(lng);
  const hasSavedPoster = !!event && event.posterVer > 0 && !removePoster;

  function toggleStation(id: string) {
    const next = stationIds.includes(id) ? stationIds.filter((x) => x !== id) : [...stationIds, id];
    setStationIds(next);
    // first station ticked and no spot chosen yet: start from the station's position
    const st = stations.find((s) => s.id === id);
    if (st && !stationIds.includes(id) && !have && st.placed) {
      setLatText(String(st.lat));
      setLngText(String(st.lng));
      if (!venue.trim()) setVenue(st.venue);
    }
  }

  async function pick(f: File | undefined) {
    if (!f) return;
    setError("");
    try {
      const blob = await posterToJpeg(f);
      if (poster) URL.revokeObjectURL(poster.url);
      setPoster({ blob, url: URL.createObjectURL(blob) });
      setRemovePoster(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't use that picture.");
    }
  }

  async function submit() {
    if (busy) return;
    if (!have) return setError("Choose where it is: move the map so the pin is on the spot, or tick a station to start from its position.");
    setBusy(true);
    setError("");
    const r = await saveEvent({
      id: event?.id,
      title, category, venue, address, summary, description, price, sponsor, link,
      lat, lng,
      startsAt: fromInput(starts),
      endsAt: fromInput(ends),
      stationIds, promoted,
      status: hidden ? "hidden" : "published",
      notify,
    });
    if (!r.ok) {
      setBusy(false);
      return setError(r.reason);
    }
    let note = editing ? "Event saved" : "Event added";
    if (poster) {
      const p = await setEventPoster(r.id, poster.blob);
      if (!p.ok) note = `${note}, but the poster didn't upload: ${p.reason}`;
    } else if (removePoster && event && event.posterVer > 0) {
      await setEventPoster(r.id, null);
    }
    setBusy(false);
    if (poster) URL.revokeObjectURL(poster.url);
    onToast(note);
    onClose();
  }

  const preview = { id: event?.id ?? "new", title: title || "Your event", category, posterVer: hasSavedPoster ? event!.posterVer : 0 };

  return (
    <Drawer title={editing ? "Edit event" : "Add an event"} onClose={onClose}>
      <div>
        <p className="mb-2 text-sm font-bold">Poster (optional)</p>
        <div className="flex items-start gap-4">
          <div className="h-32 w-24 shrink-0 overflow-hidden rounded-2xl border border-line">
            <EventPoster event={preview} src={poster?.url ?? undefined} />
          </div>
          <div className="space-y-2">
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            <button type="button" onClick={() => file.current?.click()} className={cn(btnGhost, "flex items-center gap-2")}>
              <ImagePlus size={16} /> {poster || hasSavedPoster ? "Change poster" : "Upload poster"}
            </button>
            {(poster || hasSavedPoster) && (
              <button
                type="button"
                onClick={() => { if (poster) URL.revokeObjectURL(poster.url); setPoster(null); if (hasSavedPoster) setRemovePoster(true); }}
                className="block text-sm font-bold text-bad underline"
              >
                Remove poster
              </button>
            )}
            <p className="text-xs text-muted">Any picture. It is shrunk here before it is saved. Without one, a coloured card with the name is shown.</p>
          </div>
        </div>
      </div>

      <label className="block text-sm font-bold">
        Name
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. Harare Tech Expo" className={cn(fieldCls, "mt-1.5 font-normal")} />
      </label>
      <label className="block text-sm font-bold">
        Type
        <select value={category} onChange={(e) => setCategory(e.target.value as EventCategory)} className={cn(fieldCls, "mt-1.5 font-normal")}>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label className="block text-sm font-bold">
        One short line (shown on the map card)
        <input value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={140} placeholder="e.g. Three days of startups, demos and talks" className={cn(fieldCls, "mt-1.5 font-normal")} />
      </label>
      <label className="block text-sm font-bold">
        Details (optional)
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1500} rows={4} className={cn(fieldCls, "mt-1.5 font-normal")} />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">
          Starts
          <input type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} className={cn(fieldCls, "mt-1.5 font-normal")} />
        </label>
        <label className="block text-sm font-bold">
          Ends
          <input type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} className={cn(fieldCls, "mt-1.5 font-normal")} />
        </label>
      </div>

      <label className="block text-sm font-bold">
        Venue
        <input value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={80} placeholder="e.g. Harare Intl Conference Centre" className={cn(fieldCls, "mt-1.5 font-normal")} />
      </label>
      <label className="block text-sm font-bold">
        Where exactly (optional)
        <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={120} placeholder="e.g. Hall 2, main entrance" className={cn(fieldCls, "mt-1.5 font-normal")} />
      </label>

      <fieldset>
        <legend className="mb-2 text-sm font-bold">Stations at the event</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {stations.map((s) => (
            <label key={s.id} className={cn("flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-sm", stationIds.includes(s.id) ? "border-lime bg-lime/10" : "border-line")}>
              <input type="checkbox" checked={stationIds.includes(s.id)} onChange={() => toggleStation(s.id)} className="h-4 w-4 accent-[var(--lime)]" />
              <span className="min-w-0 truncate font-semibold">{s.name}</span>
            </label>
          ))}
          {stations.length === 0 && <p className="text-sm text-muted">No stations yet.</p>}
        </div>
        <p className="mt-1.5 text-xs text-muted">Customers are shown these as &ldquo;Power banks here&rdquo; on the event.</p>
      </fieldset>

      <div>
        <p className="mb-2 text-sm font-bold">Position on the map</p>
        <LocationPicker
          lat={have ? lat : null}
          lng={have ? lng : null}
          onMove={(a, b) => {
            setLatText(a.toFixed(6));
            setLngText(b.toFixed(6));
          }}
        />
        <p className="mt-2 text-xs text-muted">Move the map so the pin is on the entrance or the main spot. Zoom in for accuracy.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold">
            Latitude
            <input value={latText} onChange={(e) => setLatText(e.target.value)} inputMode="decimal" className={cn(fieldCls, "mt-1 font-mono text-sm font-normal")} />
          </label>
          <label className="block text-xs font-bold">
            Longitude
            <input value={lngText} onChange={(e) => setLngText(e.target.value)} inputMode="decimal" className={cn(fieldCls, "mt-1 font-mono text-sm font-normal")} />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">
          Price (optional)
          <input value={price} onChange={(e) => setPrice(e.target.value)} maxLength={40} placeholder="Free, or $5 at the gate" className={cn(fieldCls, "mt-1.5 font-normal")} />
        </label>
        <label className="block text-sm font-bold">
          Organiser (optional)
          <input value={sponsor} onChange={(e) => setSponsor(e.target.value)} maxLength={60} className={cn(fieldCls, "mt-1.5 font-normal")} />
        </label>
      </div>
      <label className="block text-sm font-bold">
        More information link (optional)
        <input value={link} onChange={(e) => setLink(e.target.value)} maxLength={200} inputMode="url" placeholder="https://" className={cn(fieldCls, "mt-1.5 font-normal")} />
      </label>

      <div className="space-y-2 rounded-2xl bg-raised p-4 text-sm">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={promoted} onChange={(e) => setPromoted(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--lime)]" />
          <span><span className="font-bold">Promoted (a paid advert)</span><span className="block text-muted">Shown first in the list, with a &ldquo;Promoted&rdquo; label so customers can tell.</span></span>
        </label>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--lime)]" />
          <span><span className="font-bold">Send customers a notification</span><span className="block text-muted">Adds it to every customer&apos;s bell. Don&apos;t tick it for small edits.</span></span>
        </label>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--lime)]" />
          <span><span className="font-bold">Hide from customers</span><span className="block text-muted">Keep it as a draft until you are ready.</span></span>
        </label>
      </div>

      {error && <p className="text-sm font-semibold text-bad" role="alert">{error}</p>}
      <button onClick={submit} disabled={busy} className={cn(btnPrimary, "w-full")}>
        {busy ? "Saving…" : editing ? "Save event" : "Add event"}
      </button>
    </Drawer>
  );
}

function Row({ e, now, onEdit, onDelete }: { e: AdminEventDto; now: number; onEdit: () => void; onDelete: () => void }) {
  const ph = phase(e, now);
  return (
    <li className={cn("flex gap-4 rounded-3xl border border-line bg-surface p-4 shadow-card", ph === "ended" && "opacity-70")}>
      <div className="h-24 w-[4.5rem] shrink-0 overflow-hidden rounded-2xl border border-line">
        <EventPoster event={e} titleOnPlaceholder={false} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-heading text-lg font-bold leading-tight">{e.title}</h3>
          {ph === "live" && <Chip tone="ok">On now</Chip>}
          {ph === "ended" && <Chip>Finished</Chip>}
          {e.promoted && <Chip tone="warn">Promoted</Chip>}
          {e.status === "hidden" && <Chip>Hidden</Chip>}
        </div>
        <p className="mt-1 text-sm text-muted">{categoryLabel(e.category)} · {whenLong(e)}</p>
        <p className="text-sm text-muted">{e.venue}{e.stationIds.length > 0 && ` · ${e.stationIds.length} station${e.stationIds.length === 1 ? "" : "s"}`}</p>
        <div className="mt-3 flex gap-2">
          <button onClick={onEdit} className={cn(btnGhost, "flex items-center gap-2 !px-4 !py-2")}><Pencil size={14} /> Edit</button>
          <button onClick={onDelete} aria-label={`Delete ${e.title}`} className={cn(btnGhost, "flex items-center gap-2 !px-4 !py-2 hover:!border-bad hover:text-bad")}><Trash2 size={14} /> Delete</button>
        </div>
      </div>
    </li>
  );
}

export default function EventsView({ onToast }: { onToast: (m: string) => void }) {
  const { events, now, deleteEvent } = useAdmin();
  const [form, setForm] = useState<{ event: AdminEventDto | null } | null>(null);
  const [del, setDel] = useState<AdminEventDto | null>(null);
  const current = events.filter((e) => phase(e, now) !== "ended").sort((a, b) => a.startsAt - b.startsAt);
  const past = events.filter((e) => phase(e, now) === "ended");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Events show on the customers&apos; map as posters and in the &ldquo;Upcoming events&rdquo; panel. Place them where the stations are.
        </p>
        <button onClick={() => setForm({ event: null })} className={btnPrimary}>Add event</button>
      </div>

      {events.length === 0 && (
        <Card>
          <div className="flex items-center gap-4 text-sm text-muted">
            <Megaphone size={28} className="shrink-0 text-lime" />
            <p>No events yet. Add the first one: pick a name, a time, a spot on the map and (if you have one) a poster.</p>
          </div>
        </Card>
      )}

      <ul className="grid gap-4 lg:grid-cols-2">
        {current.map((e) => <Row key={e.id} e={e} now={now} onEdit={() => setForm({ event: e })} onDelete={() => setDel(e)} />)}
      </ul>

      {past.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm font-bold text-muted">Finished events ({past.length})</summary>
          <ul className="mt-3 grid gap-4 lg:grid-cols-2">
            {past.map((e) => <Row key={e.id} e={e} now={now} onEdit={() => setForm({ event: e })} onDelete={() => setDel(e)} />)}
          </ul>
        </details>
      )}

      {form && <EventForm key={form.event?.id ?? "new"} event={form.event} onClose={() => setForm(null)} onToast={onToast} />}
      {del && (
        <ConfirmModal
          title={`Delete ${del.title}?`}
          body="It disappears from the customers' map and list, and its notification is removed. This can't be undone. To keep it for later, hide it instead."
          confirmLabel="Delete event"
          danger
          onClose={() => setDel(null)}
          onConfirm={async () => {
            const r = await deleteEvent(del.id);
            if (!r.ok) return r.reason;
            onToast("Event deleted");
          }}
        />
      )}
    </div>
  );
}
