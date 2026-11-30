"use client";

// The phone's position. Distances and the "you are here" marker are worked out on the phone; the position is only
// sent to our server when the customer asks for directions (it has to go to the routing service to plan a route).
// The browser asks for permission when the customer agrees on the first-visit card, taps "locate me" or asks for
// directions (or never, if they already allowed it earlier).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { distanceM } from "./geo";
import type { LatLng } from "./geo";

export type Fix = LatLng & { accuracy: number };
export type LocationState = "off" | "asking" | "on" | "denied" | "unavailable";

/** What the browser says about permission, before we ask: "prompt" = it will ask, "unknown" = it can't tell us. */
export type Permission = "granted" | "prompt" | "denied" | "unknown";

type Ctx = { pos: Fix | null; state: LocationState; message: string; locate: () => void; permission: Permission };

const LocationContext = createContext<Ctx | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [pos, setPos] = useState<Fix | null>(null);
  const [state, setState] = useState<LocationState>("off");
  const [message, setMessage] = useState("");
  const [permission, setPermission] = useState<Permission>("unknown");
  const watch = useRef<number | null>(null);

  const start = useCallback(() => {
    if (watch.current !== null) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("unavailable");
      setMessage("This phone or browser can't share its location.");
      return;
    }
    setState((s) => (s === "on" ? s : "asking"));
    watch.current = navigator.geolocation.watchPosition(
      (p) => {
        const next: Fix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        setPos((prev) => (prev && distanceM(prev, next) < 15 && next.accuracy >= prev.accuracy * 0.8 ? prev : next)); // ignore tiny jitter
        setState("on");
        setMessage("");
      },
      (err) => {
        if (err.code === 1) {
          setState("denied");
          setMessage("Location is blocked. Allow it for this site in your browser settings, then tap again.");
          if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
          watch.current = null;
        } else {
          setState((s) => (s === "on" ? s : "unavailable"));
          setMessage("Can't find your location right now. Try again outside or with GPS on.");
        }
      },
      { enableHighAccuracy: false, maximumAge: 15_000, timeout: 20_000 }
    );
  }, []);

  // if they already said yes on an earlier visit, just continue quietly
  useEffect(() => {
    let alive = true;
    let status: PermissionStatus | null = null;
    const apply = (r: PermissionStatus) => {
      if (!alive) return;
      setPermission(r.state === "granted" || r.state === "denied" ? r.state : "prompt");
      if (r.state === "granted") start();
    };
    navigator.permissions
      ?.query({ name: "geolocation" as PermissionName })
      .then((r) => {
        status = r;
        apply(r);
        r.onchange = () => apply(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (status) status.onchange = null;
      if (watch.current !== null && typeof navigator !== "undefined") navigator.geolocation?.clearWatch(watch.current);
      watch.current = null;
    };
  }, [start]);

  const value = useMemo<Ctx>(() => ({ pos, state, message, locate: start, permission }), [pos, state, message, start, permission]);
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation(): Ctx {
  const c = useContext(LocationContext);
  if (!c) throw new Error("useLocation must be used inside LocationProvider");
  return c;
}
