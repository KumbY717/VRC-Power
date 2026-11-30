"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import Mascot from "@/components/shared/Mascot";
import { useLocation } from "@/lib/location";

const KEY = "vrc-location-intro-v1";

/**
 * Shown once, the first time someone opens the map on this phone. It explains why we want their location before the
 * browser's own permission box appears (people say no to boxes that arrive without a reason, and a "no" is hard to undo).
 */
export default function LocationIntro() {
  const { state, permission, locate } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(KEY) === "1";
    } catch {
      /* blocked storage: show it this once */
    }
    // nothing to ask when they have already answered the browser, or the phone can't share a location
    setOpen(!seen && state === "off" && (permission === "prompt" || permission === "unknown"));
  }, [permission, state]);

  function close() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
  }

  if (!open) return null;
  return (
    <>
      <div className="anim-fade fixed inset-0 z-[60] bg-black/45" aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="loc-intro-title" className="fixed inset-0 z-[61] grid place-items-center p-5">
        <div className="anim-sheet w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-center shadow-card">
          <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-lime/15">
            <Mascot size={44} />
          </div>
          <h2 id="loc-intro-title" className="font-heading text-xl font-bold">Find power banks near you</h2>
          <p className="mt-2 text-sm text-muted">
            Share your location and the map will show where you are, sort stations nearest first and give you directions to them.
          </p>
          <p className="mt-2 flex items-start justify-center gap-1.5 text-xs text-muted">
            <MapPin size={14} className="mt-px shrink-0" />
            <span>Your location stays on your phone. It is only used to plan a route when you ask for directions.</span>
          </p>
          <button
            onClick={() => {
              close();
              locate();
            }}
            className="mt-5 w-full rounded-full bg-lime py-3.5 text-[15px] font-bold text-ink hover:brightness-105"
          >
            Use my location
          </button>
          <button onClick={close} className="mt-2 w-full rounded-full py-3 text-sm font-semibold text-muted hover:text-fg">
            Not now
          </button>
        </div>
      </div>
    </>
  );
}
