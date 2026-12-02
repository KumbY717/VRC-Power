"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, BellRing, CalendarDays, MapPin, Megaphone, UserPlus, Users, X } from "lucide-react";
import type { NotificationDto } from "@/lib/appTypes";
import { cn } from "@/lib/cn";
import { ago, useEvents } from "@/lib/events";
import { usePeople } from "@/lib/people";
import { usePlaces } from "@/lib/places";

/**
 * A bell next to the balance, with the number of unread notifications on it. Opening it shows the list and marks
 * everything as read; the ones that were new stay highlighted until it is closed.
 */
export default function NotificationsBell({ onOpen }: { onOpen: (kind: "event" | "place", id: string) => void }) {
  const { notes, unread, markSeen, byId, now } = useEvents();
  const { byId: placeById } = usePlaces();
  const people = usePeople();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<NotificationDto[]>([]);
  const panel = useRef<HTMLDivElement>(null);

  function openIt() {
    setShown(notes); // keep the "new" highlight for as long as the list is open
    setOpen(true);
    if (unread > 0) markSeen();
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const list = open ? shown : [];
  const label = unread > 0 ? `Notifications, ${unread} new` : "Notifications";
  return (
    <>
      <button
        onClick={() => (open ? setOpen(false) : openIt())}
        aria-label={label}
        aria-expanded={open}
        className={cn("relative grid h-11 w-11 shrink-0 place-items-center rounded-full border bg-surface map-glass shadow-card hover:border-lime", open ? "border-lime" : "border-line")}
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-bg bg-bad px-1 text-[11px] font-bold leading-none text-ink" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-label="Notifications"
            className="anim-sheet fixed left-3 right-3 top-[4.75rem] z-50 flex max-h-[min(30rem,calc(100dvh-8rem))] flex-col rounded-3xl border border-line bg-surface shadow-card outline-none md:left-auto md:right-[var(--edge)] md:top-[5rem] md:w-96"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <h2 className="font-heading text-lg font-bold">Notifications</h2>
              <button onClick={() => setOpen(false)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-raised text-muted hover:text-fg">
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto p-2">
              {list.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted">Nothing yet. New events, places and reminders will show up here.</p>
              ) : (
                <ul>
                  {list.map((n) => {
                    const ev = n.eventId ? byId(n.eventId) : undefined;
                    const pl = !ev && n.placeId ? placeById(n.placeId) : undefined;
                    const target: { kind: "event" | "place" | "person" | "family"; id: string } | null = ev ? { kind: "event", id: ev.id } : pl ? { kind: "place", id: pl.id } : n.kind === "family" ? { kind: "family", id: "" } : n.personId ? { kind: "person", id: n.personId } : null;
                    const Icon = (n.kind === "friend" || n.kind === "family") ? Users : n.kind === "follow" ? UserPlus : n.kind === "reminder" ? BellRing : n.kind === "place" ? MapPin : n.kind === "event" ? CalendarDays : Megaphone;
                    const body = (
                      <>
                        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", n.unread ? "bg-lime text-ink" : "bg-raised text-muted")}>
                          <Icon size={18} />
                        </span>
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block text-sm font-bold">{n.title}</span>
                          {n.body && <span className="mt-0.5 block text-xs text-muted">{n.body}</span>}
                          <span className="mt-1 block text-[11px] text-muted">{ago(n.at, now)}{target ? " · Tap to open" : ""}</span>
                        </span>
                        {n.unread && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-lime" aria-label="New" />}
                      </>
                    );
                    const cls = cn("flex w-full items-start gap-3 rounded-2xl p-3 text-left", n.unread && "bg-lime/10");
                    return (
                      <li key={n.id}>
                        {target ? (
                          <button
                            className={cn(cls, "hover:bg-raised")}
                            onClick={() => {
                              setOpen(false);
                              if (target.kind === "family") people.openFamily();
                              else if (target.kind === "person") people.openProfile(target.id);
                              else onOpen(target.kind, target.id);
                            }}
                          >
                            {body}
                          </button>
                        ) : (
                          <div className={cls}>{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
