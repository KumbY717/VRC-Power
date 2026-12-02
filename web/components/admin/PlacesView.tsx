"use client";

import { useRef, useState } from "react";
import { ImagePlus, MapPinned, Pencil, Star, Trash2 } from "lucide-react";
import PlaceCover from "@/components/places/PlaceCover";
import LocationPicker from "@/components/map/LocationPicker";
import { Card, Chip, ConfirmModal, Drawer, btnGhost, btnPrimary, fieldCls } from "./ui";
import { useAdmin } from "@/lib/admin";
import type { AdminPlaceDto, PlaceCategory } from "@/lib/appTypes";
import { cn } from "@/lib/cn";
import { PLACE_CATEGORIES, placeCategoryLabel, ratingText } from "@/lib/placeInfo";
import { posterToJpeg } from "@/lib/photo";

function PlaceForm({ place, onClose, onToast }: { place: AdminPlaceDto | null; onClose: () => void; onToast: (m: string) => void }) {
  const { stations, savePlace, setPlaceCover } = useAdmin();
  const editing = place !== null;
  const [name, setName] = useState(place?.name ?? "");
  const [category, setCategory] = useState<PlaceCategory>(place?.category ?? "park");
  const [summary, setSummary] = useState(place?.summary ?? "");
  const [description, setDescription] = useState(place?.description ?? "");
  const [address, setAddress] = useState(place?.address ?? "");
  const [hours, setHours] = useState(place?.hours ?? "");
  const [price, setPrice] = useState(place?.price ?? "");
  const [phone, setPhone] = useState(place?.phone ?? "");
  const [link, setLink] = useState(place?.link ?? "");
  const [latText, setLatText] = useState(place ? String(place.lat) : "");
  const [lngText, setLngText] = useState(place ? String(place.lng) : "");
  const [stationIds, setStationIds] = useState<string[]>(place?.stationIds ?? []);
  const [featured, setFeatured] = useState(place?.featured ?? false);
  const [hidden, setHidden] = useState(place?.status === "hidden");
  const [notify, setNotify] = useState(!editing);
  const [cover, setCover] = useState<{ blob: Blob; url: string } | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const lat = latText.trim() === "" ? NaN : Number(latText);
  const lng = lngText.trim() === "" ? NaN : Number(lngText);
  const have = Number.isFinite(lat) && Number.isFinite(lng);
  const hasSaved = !!place && place.coverVer > 0 && !removeCover;

  function toggleStation(id: string) {
    const st = stations.find((s) => s.id === id);
    if (st && !stationIds.includes(id) && !have && st.placed) {
      setLatText(String(st.lat));
      setLngText(String(st.lng));
    }
    setStationIds(stationIds.includes(id) ? stationIds.filter((x) => x !== id) : [...stationIds, id]);
  }

  async function pick(f: File | undefined) {
    if (!f) return;
    setError("");
    try {
      const blob = await posterToJpeg(f);
      if (cover) URL.revokeObjectURL(cover.url);
      setCover({ blob, url: URL.createObjectURL(blob) });
      setRemoveCover(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't use that picture.");
    }
  }

  async function submit() {
    if (busy) return;
    if (!have) return setError("Choose where it is: move the map so the pin is on the spot, or tick a station to start from its position.");
    setBusy(true);
    setError("");
    const r = await savePlace({ id: place?.id, name, category, summary, description, address, lat, lng, hours, price, phone, link, stationIds, featured, status: hidden ? "hidden" : "published", notify });
    if (!r.ok) {
      setBusy(false);
      return setError(r.reason);
    }
    let note = editing ? "Place saved" : "Place added";
    if (cover) {
      const p = await setPlaceCover(r.id, cover.blob);
      if (!p.ok) note = `${note}, but the picture didn't upload: ${p.reason}`;
    } else if (removeCover && place && place.coverVer > 0) await setPlaceCover(r.id, null);
    setBusy(false);
    if (cover) URL.revokeObjectURL(cover.url);
    onToast(note);
    onClose();
  }

  const preview = { id: place?.id ?? "new", name: name || "Your place", category, coverVer: hasSaved ? place!.coverVer : 0 };
  const lbl = "block text-sm font-bold";
  const inp = cn(fieldCls, "mt-1.5 font-normal");

  return (
    <Drawer title={editing ? "Edit place" : "Add a place"} onClose={onClose}>
      <div>
        <p className="mb-2 text-sm font-bold">Cover picture (recommended)</p>
        <div className="flex items-start gap-4">
          <div className="h-24 w-36 shrink-0 overflow-hidden rounded-2xl border border-line">
            <PlaceCover place={preview} src={cover?.url ?? undefined} />
          </div>
          <div className="space-y-2">
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            <button type="button" onClick={() => file.current?.click()} className={cn(btnGhost, "flex items-center gap-2")}>
              <ImagePlus size={16} /> {cover || hasSaved ? "Change picture" : "Upload picture"}
            </button>
            {(cover || hasSaved) && (
              <button type="button" onClick={() => { if (cover) URL.revokeObjectURL(cover.url); setCover(null); if (hasSaved) setRemoveCover(true); }} className="block text-sm font-bold text-bad underline">
                Remove picture
              </button>
            )}
            <p className="text-xs text-muted">A wide, bright photo works best. It is shrunk here before it is saved.</p>
          </div>
        </div>
      </div>

      <label className={lbl}>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inp} /></label>
      <label className={lbl}>
        Type
        <select value={category} onChange={(e) => setCategory(e.target.value as PlaceCategory)} className={inp}>
          {PLACE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label className={lbl}>One short line<input value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={140} placeholder="e.g. Shady lawns in the middle of town" className={inp} /></label>
      <label className={lbl}>About the place<textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={4} className={inp} /></label>
      <label className={lbl}>Address or directions<input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={120} className={inp} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className={lbl}>Opening hours<input value={hours} onChange={(e) => setHours(e.target.value)} maxLength={120} placeholder="Daily, 8am to 6pm" className={inp} /></label>
        <label className={lbl}>Price<input value={price} onChange={(e) => setPrice(e.target.value)} maxLength={60} placeholder="Free entry, $$" className={inp} /></label>
        <label className={lbl}>Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} inputMode="tel" className={inp} /></label>
        <label className={lbl}>Website<input value={link} onChange={(e) => setLink(e.target.value)} maxLength={200} inputMode="url" placeholder="https://" className={inp} /></label>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-bold">Power bank stations here or next to it</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {stations.map((s) => (
            <label key={s.id} className={cn("flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-sm", stationIds.includes(s.id) ? "border-lime bg-lime/10" : "border-line")}>
              <input type="checkbox" checked={stationIds.includes(s.id)} onChange={() => toggleStation(s.id)} className="h-4 w-4 accent-[var(--lime)]" />
              <span className="min-w-0 truncate font-semibold">{s.name}</span>
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">Customers see these as &ldquo;Power banks here&rdquo;. Leave empty if there is no station.</p>
      </fieldset>

      <div>
        <p className="mb-2 text-sm font-bold">Position on the map</p>
        <LocationPicker lat={have ? lat : null} lng={have ? lng : null} onMove={(a, b) => { setLatText(a.toFixed(6)); setLngText(b.toFixed(6)); }} />
        <p className="mt-2 text-xs text-muted">Move the map so the pin is on the entrance or main spot. Zoom in for accuracy.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold">Latitude<input value={latText} onChange={(e) => setLatText(e.target.value)} inputMode="decimal" className={cn(fieldCls, "mt-1 font-mono text-sm font-normal")} /></label>
          <label className="block text-xs font-bold">Longitude<input value={lngText} onChange={(e) => setLngText(e.target.value)} inputMode="decimal" className={cn(fieldCls, "mt-1 font-mono text-sm font-normal")} /></label>
        </div>
      </div>

      <div className="space-y-2 rounded-2xl bg-raised p-4 text-sm">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--lime)]" />
          <span><span className="font-bold">Featured</span><span className="block text-muted">Shown first in the Places tab.</span></span>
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
      <button onClick={submit} disabled={busy} className={cn(btnPrimary, "w-full")}>{busy ? "Saving…" : editing ? "Save place" : "Add place"}</button>
    </Drawer>
  );
}

export default function PlacesView({ onToast }: { onToast: (m: string) => void }) {
  const { places, deletePlace } = useAdmin();
  const [form, setForm] = useState<{ place: AdminPlaceDto | null } | null>(null);
  const [del, setDel] = useState<AdminPlaceDto | null>(null);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">Places are the spots worth visiting: resorts, parks, restaurants, family hangouts. Customers browse, rate and post memories about them in the Places tab.</p>
        <button onClick={() => setForm({ place: null })} className={btnPrimary}>Add place</button>
      </div>
      {places.length === 0 && (
        <Card>
          <div className="flex items-center gap-4 text-sm text-muted"><MapPinned size={28} className="shrink-0 text-lime" /><p>No places yet. Add the first one with a cover picture, a short line and its spot on the map.</p></div>
        </Card>
      )}
      <ul className="grid gap-4 lg:grid-cols-2">
        {places.map((p) => (
          <li key={p.id} className="flex gap-4 rounded-3xl border border-line bg-surface p-4 shadow-card">
            <div className="h-24 w-32 shrink-0 overflow-hidden rounded-2xl border border-line"><PlaceCover place={p} titleOnPlaceholder={false} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-heading text-lg font-bold leading-tight">{p.name}</h3>
                {p.featured && <Chip tone="warn">Featured</Chip>}
                {p.status === "hidden" && <Chip>Hidden</Chip>}
              </div>
              <p className="mt-1 text-sm text-muted">{placeCategoryLabel(p.category)}{p.stationIds.length > 0 && ` · ${p.stationIds.length} station${p.stationIds.length === 1 ? "" : "s"}`}</p>
              <p className="flex items-center gap-1 text-sm text-muted"><Star size={13} className="text-sun" fill="currentColor" /> {ratingText(p.rating)}{p.rating.count > 0 && ` (${p.rating.count})`} · {p.memories} memor{p.memories === 1 ? "y" : "ies"}</p>
              <div className="mt-3 flex gap-2">
                <button onClick={() => setForm({ place: p })} className={cn(btnGhost, "flex items-center gap-2 !px-4 !py-2")}><Pencil size={14} /> Edit</button>
                <button onClick={() => setDel(p)} aria-label={`Delete ${p.name}`} className={cn(btnGhost, "flex items-center gap-2 !px-4 !py-2 hover:!border-bad hover:text-bad")}><Trash2 size={14} /> Delete</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {form && <PlaceForm key={form.place?.id ?? "new"} place={form.place} onClose={() => setForm(null)} onToast={onToast} />}
      {del && (
        <ConfirmModal
          title={`Delete ${del.name}?`}
          body="The place disappears, and so do its ratings, comments and memories. This can't be undone. To keep it for later, hide it instead."
          confirmLabel="Delete place"
          danger
          onClose={() => setDel(null)}
          onConfirm={async () => {
            const r = await deletePlace(del.id);
            if (!r.ok) return r.reason;
            onToast("Place deleted");
          }}
        />
      )}
    </div>
  );
}
