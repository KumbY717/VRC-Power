"use client";

// The places customers can browse, read from the server now and then. Hearts (saved places) are applied at once and
// undone if the server says no.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { callApi } from "./api";
import type { PlaceDto, RatingSummary } from "./appTypes";
import { distanceM } from "./geo";
import type { LatLng } from "./geo";
import type { Station } from "./mock";

type Ctx = {
  places: PlaceDto[];
  byId: (id: string) => PlaceDto | undefined;
  /** the heart on a place */
  setSaved: (id: string, on: boolean) => Promise<{ ok: true } | { ok: false; reason: string }>;
  /** a rating or memory changed: update the numbers shown on the cards */
  patchPlace: (id: string, patch: { rating?: RatingSummary; memories?: number }) => void;
  reload: () => Promise<void>;
  loaded: boolean;
  /** whether place pins are drawn on the map */
  pins: boolean;
  setPins: (on: boolean) => void;
};

const PlacesContext = createContext<Ctx | null>(null);
const PINS_KEY = "vrc-map-places-v1";

export function PlacesProvider({ children }: { children: React.ReactNode }) {
  const [raw, setRaw] = useState<PlaceDto[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pins, setPinsState] = useState(true);
  const alive = useRef(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(PINS_KEY) === "off") setPinsState(false);
    } catch {
      /* ignore */
    }
  }, []);
  const setPins = useCallback((on: boolean) => {
    setPinsState(on);
    try {
      localStorage.setItem(PINS_KEY, on ? "on" : "off");
    } catch {
      /* private mode: lasts until they leave */
    }
  }, []);

  const load = useCallback(async () => {
    const r = await callApi<{ places: PlaceDto[] }>("/api/places");
    if (!alive.current) return;
    if (r.ok) setRaw(r.data.places);
    setLoaded(true);
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const poll = setInterval(onVisible, 120_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const setSaved = useCallback<Ctx["setSaved"]>(
    async (id, on) => {
      const before = raw;
      setRaw((l) => l.map((p) => (p.id === id ? { ...p, saved: on } : p)));
      const r = await callApi("/api/places/save", { id, on });
      if (!r.ok) {
        if (alive.current) setRaw(before);
        return { ok: false, reason: r.message };
      }
      return { ok: true };
    },
    [raw]
  );

  const patchPlace = useCallback<Ctx["patchPlace"]>((id, patch) => setRaw((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p))), []);

  // featured first, then best rated, then by name
  const places = useMemo(
    () => [...raw].sort((a, b) => Number(b.featured) - Number(a.featured) || b.rating.avg * Math.min(b.rating.count, 5) - a.rating.avg * Math.min(a.rating.count, 5) || a.name.localeCompare(b.name)),
    [raw]
  );
  const byId = useCallback((id: string) => raw.find((p) => p.id === id), [raw]);
  const value = useMemo<Ctx>(() => ({ places, byId, setSaved, patchPlace, reload: load, loaded, pins, setPins }), [places, byId, setSaved, patchPlace, load, loaded, pins, setPins]);
  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

export function usePlaces() {
  const ctx = useContext(PlacesContext);
  if (!ctx) throw new Error("usePlaces must be used inside <PlacesProvider>");
  return ctx;
}

/** A place dressed as a station, so the in-app directions card can take people there. */
export function placeAsStation(p: PlaceDto, pos: LatLng | null): Station {
  return { id: `place:${p.id}`, code: "", name: p.name, venue: "", address: p.address, lat: p.lat, lng: p.lng, status: "online", slots: [], distanceM: pos ? distanceM(pos, p) : null };
}
