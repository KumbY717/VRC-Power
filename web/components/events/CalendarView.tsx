"use client";

import { useMemo, useRef, useState } from "react";
import { Bell, BellRing, Check, ChevronLeft, ChevronRight, Lock, MapPin, Pencil, Plus, UserRound, Users } from "lucide-react";
import EventComposer from "./EventComposer";
import { SlidingTabs } from "@/components/shared/Motion";
import EventPoster, { CategoryIcon } from "./EventPoster";
import { FriendsLine } from "@/components/people/Person";
import type { EventDto, RemindKey } from "@/lib/appTypes";
import { DAY, Segment, WEEKDAYS, barColor, dateNum, dayLabel, dayOf, dayShort, dayStart, eventsOnDay, monthFirstDay, monthLabel, monthWeeks, reminderDay, spanOf, weekSegments, ymOf } from "@/lib/calendar";
import { CATEGORIES, REMINDERS, categoryLabel, eventTime, phase } from "@/lib/eventInfo";
import { useEvents } from "@/lib/events";
import { cn } from "@/lib/cn";

export type CalState = { y: number; m: number; day: number };
export const calendarToday = (now: number): CalState => ({ ...ymOf(dayOf(now)), day: dayOf(now) });

type Layer = "all" | "going" | "plans";
const LAYERS: { id: Layer; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "going", label: "I'm going" },
  { id: "plans", label: "My plans" },
];
const baseColor = (e: EventDto) => barColor(e, (CATEGORIES.find((c) => c.id === e.category) ?? CATEGORIES[CATEGORIES.length - 1]).colors[0]);
const LANES_WIDE = 4;
const LANES_NARROW = 2;

/** One stretch of an event inside one week: a coloured bar with a little picture, and arrows when it carries on. */
function Bar({ s, now, onPick }: { s: Segment; now: number; onPick: () => void }) {
  const e = s.event;
  const span = s.to - s.from + 1;
  const ended = e.endsAt <= now;
  return (
    <button
      onClick={onPick}
      aria-label={`${e.title}${span > 1 || s.fromBefore || s.toAfter ? ", several days" : ""}${e.goingMe ? ", you're going" : ""}${e.remind ? ", reminder set" : ""}`}
      style={{ gridColumn: `${s.from + 1} / ${s.to + 2}`, gridRow: 2 + s.lane, backgroundColor: baseColor(e) }}
      className={cn(
        "relative z-10 my-px flex min-w-0 items-center gap-1 overflow-hidden px-1 text-left text-[10px] font-bold leading-none text-white hover:brightness-110 sm:text-[11px]",
        s.fromBefore ? "rounded-l-sm pl-0" : "ml-0.5 rounded-l-full",
        s.toAfter ? "rounded-r-sm" : "mr-0.5 rounded-r-full",
        ended && "opacity-60"
      )}
    >
      {s.fromBefore && <ChevronLeft size={12} className="shrink-0" aria-hidden="true" />}
      <span className="hidden h-4 w-4 shrink-0 overflow-hidden rounded-full bg-white/20 sm:block" aria-hidden="true"><EventPoster event={e} titleOnPlaceholder={false} /></span>
      <span className="min-w-0 flex-1 truncate">{e.title}</span>
      <span className={cn("shrink-0 items-center gap-0.5", span > 1 ? "inline-flex" : "hidden sm:inline-flex")} aria-hidden="true">
        {e.remind && <BellRing size={11} />}
        {e.goingMe && <Check size={11} strokeWidth={3} />}
        {span > 2 && e.going > 0 && <span className="hidden items-center gap-0.5 lg:inline-flex"><Users size={10} />{e.going}</span>}
      </span>
      {s.toAfter && <ChevronRight size={12} className="shrink-0" aria-hidden="true" />}
    </button>
  );
}

/** A day's event, as a card with its picture, time, place, who's going and the reminder. */
function AgendaCard({ i, e, day, now, onOpen, onEdit, onToast }: { i: number; e: EventDto; day: number; now: number; onOpen: () => void; onEdit: () => void; onToast: (m: string) => void }) {
  const { setGoing } = useEvents();
  const { from, to } = spanOf(e);
  const days = to - from + 1;
  const ph = phase(e, now);
  const mine = !!e.personal?.mine;
  const privateMine = mine && e.personal?.visibility === "private";
  const rem = REMINDERS.find((r) => r.key === e.remind);
  const color = baseColor(e);

  async function remind(key: RemindKey | null) {
    const r = await setGoing(e.id, key !== null || e.goingMe, key);
    if (!r.ok) onToast(r.reason);
  }
  async function toggleGoing() {
    const r = await setGoing(e.id, !e.goingMe, e.goingMe ? null : e.remind);
    if (!r.ok) onToast(r.reason);
    else onToast(e.goingMe ? "Removed from your plans" : "You're going. See you there!");
  }

  const time =
    days === 1 ? `${eventTime(e.startsAt)} to ${eventTime(e.endsAt)}` : day === from ? `From ${eventTime(e.startsAt)}` : day === to ? `Until ${eventTime(e.endsAt)}` : "All day";
  return (
    <li className="rise overflow-hidden rounded-3xl border border-line bg-surface shadow-card" style={{ borderLeft: `5px solid ${color}`, ["--i" as string]: Math.min(i, 6) }}>
      <div className="flex gap-3 p-3">
        <button onClick={onOpen} aria-label={`Open ${e.title}`} className="h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-2xl bg-raised">
          <EventPoster event={e} titleOnPlaceholder={false} />
        </button>
        <div className="min-w-0 flex-1 space-y-1 leading-tight">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5"><CategoryIcon category={e.category} size={10} /> {categoryLabel(e.category)}</span>
            {ph === "live" && <span className="rounded-full bg-lime px-2 py-0.5 text-ink">On now</span>}
            {ph === "ended" && <span className="rounded-full bg-raised px-2 py-0.5 text-muted">Finished</span>}
            {e.personal && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-white" style={{ backgroundColor: color }}>
                {privateMine ? <><Lock size={10} /> Only you</> : mine ? <><Users size={10} /> {e.personal?.visibility === "family" ? "Shared with family" : "Shared with friends"}</> : <><UserRound size={10} /> {e.personal.owner}</>}
              </span>
            )}
          </div>
          <button onClick={onOpen} className="block w-full truncate text-left font-heading text-base font-bold hover:underline">{e.title}</button>
          <p className="text-xs font-semibold text-muted">{time}</p>
          {e.venue && e.venue !== "Anywhere" && <p className="flex items-center gap-1 text-xs text-muted"><MapPin size={11} className="shrink-0" /><span className="truncate">{e.venue}</span></p>}
        </div>
        {mine && (
          <button onClick={onEdit} aria-label={`Change ${e.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-muted hover:text-fg"><Pencil size={15} /></button>
        )}
      </div>

      {days > 1 && (
        <div className="flex items-center gap-2 px-3 pb-2" aria-label={`Day ${day - from + 1} of ${days}`}>
          <span className="shrink-0 text-[11px] font-bold">Day {day - from + 1} of {days}</span>
          <span className="flex min-w-0 flex-1 gap-0.5" aria-hidden="true">
            {Array.from({ length: Math.min(days, 14) }, (_, i) => (
              <span key={i} className={cn("h-1.5 flex-1 rounded-full", from + i < day ? "opacity-50" : from + i === day ? "" : "bg-raised")} style={from + i <= day ? { backgroundColor: color } : undefined} />
            ))}
          </span>
        </div>
      )}

      <div className="space-y-2 border-t border-line px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-muted">
          {e.going > 0 && <span className="inline-flex items-center gap-1"><Users size={13} /> {e.going} going</span>}
          {e.remind && rem && <span className="inline-flex items-center gap-1 text-lime"><BellRing size={13} /> Reminder {rem.label.toLowerCase()}, {eventTime(e.startsAt - rem.ms)}</span>}
        </div>
        {e.friends.length > 0 && <FriendsLine friends={e.friends} going={e.going} />}

        {ph !== "ended" && (
          <div className="flex flex-wrap items-center gap-2">
            {!privateMine && (
              <button onClick={() => void toggleGoing()} aria-pressed={e.goingMe} className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold", e.goingMe ? "bg-lime text-ink" : "border-2 border-lime text-lime hover:bg-lime/10")}>
                {e.goingMe ? <><Check size={13} strokeWidth={3} /> Going</> : "I'm going"}
              </button>
            )}
            {(e.goingMe || privateMine) && (
              <span className="flex flex-wrap items-center gap-1" role="group" aria-label="Reminder">
                <Bell size={13} className="text-muted" aria-hidden="true" />
                {REMINDERS.map((r) => (
                  <button key={r.key} onClick={() => void remind(e.remind === r.key ? null : r.key)} aria-pressed={e.remind === r.key} className={cn("rounded-full border-2 px-2.5 py-1 text-[11px] font-bold", e.remind === r.key ? "border-lime bg-lime text-ink" : "border-line hover:border-lime")}>
                    {r.key === "1d" ? "1 d" : r.key === "3h" ? "3 h" : "1 h"}
                  </button>
                ))}
              </span>
            )}
            <button onClick={onOpen} className="ml-auto text-xs font-bold text-lime underline">Open</button>
          </div>
        )}
        {ph === "ended" && <button onClick={onOpen} className="text-xs font-bold text-lime underline">Open</button>}
      </div>
    </li>
  );
}

/**
 * The month as a calendar. Events are bars that stretch across the days they cover (arrows show one carrying on into
 * the next week), with a bell for a reminder, a tick when you're going and the number of people going. Tap a day
 * for the details underneath.
 */
export default function CalendarView({ state, onState, onOpen, onToast }: { state: CalState; onState: (s: CalState) => void; onOpen: (id: string) => void; onToast: (m: string) => void }) {
  const { calendar, now } = useEvents();
  const [layer, setLayer] = useState<Layer>("all");
  const [composer, setComposer] = useState<{ event?: EventDto } | null>(null);
  const { y, m, day } = state;
  // which way the month last moved: 0 until it has, so the first showing is left to the view swap
  const dir = useRef<-1 | 0 | 1>(0);
  const today = dayOf(now);

  const list = useMemo(() => calendar.filter((e) => (layer === "going" ? e.goingMe : layer === "plans" ? !!e.personal : true)), [calendar, layer]);
  const weeks = useMemo(() => monthWeeks(y, m), [y, m]);
  const rows = useMemo(() => weeks.map((w) => ({ week: w, ...weekSegments(w, list) })), [weeks, list]);
  const bellDays = useMemo(() => new Set(list.map((e) => (e.remind ? reminderDay(e) : null)).filter((d): d is number => d !== null)), [list]);

  const stats = useMemo(() => {
    const mf = monthFirstDay(y, m);
    const ml = monthFirstDay(m === 11 ? y + 1 : y, (m + 1) % 12) - 1;
    const inMonth = list.filter((e) => {
      const sp = spanOf(e);
      return sp.to >= mf && sp.from <= ml;
    });
    return { events: inMonth.length, going: inMonth.filter((e) => e.goingMe).length, reminders: inMonth.filter((e) => e.remind).length, plans: inMonth.filter((e) => e.personal).length };
  }, [list, y, m]);

  const selected = useMemo(() => eventsOnDay(list, day), [list, day]);
  const go = (dm: number) => {
    const t = m + dm;
    const ny = y + Math.floor(t / 12);
    const nm = ((t % 12) + 12) % 12;
    dir.current = dm > 0 ? 1 : -1;
    onState({ y: ny, m: nm, day: ymOf(day).m === nm && ymOf(day).y === ny ? day : Math.floor(Date.UTC(ny, nm, 1) / DAY) });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button onClick={() => go(-1)} aria-label="Previous month" className="grid h-10 w-10 place-items-center rounded-full border-2 border-line hover:border-lime"><ChevronLeft size={18} /></button>
          <h2 key={`${y}-${m}`} className={cn("min-w-[9.5rem] text-center font-heading text-xl font-bold", dir.current > 0 ? "month-next" : dir.current < 0 ? "month-prev" : "")} aria-live="polite">{monthLabel(y, m)}</h2>
          <button onClick={() => go(1)} aria-label="Next month" className="grid h-10 w-10 place-items-center rounded-full border-2 border-line hover:border-lime"><ChevronRight size={18} /></button>
        </div>
        <button onClick={() => {
          const t = calendarToday(now);
          dir.current = t.y * 12 + t.m >= y * 12 + m ? 1 : -1;
          onState(t);
        }} className="rounded-full border-2 border-line px-3.5 py-2 text-xs font-bold hover:border-lime">Today</button>
        <button onClick={() => setComposer({})} className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-lime px-4 py-2.5 text-sm font-bold text-ink hover:brightness-105"><Plus size={16} strokeWidth={3} /> Add event</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SlidingTabs size="sm" label="What to show" items={LAYERS} value={layer} onChange={setLayer} className="!w-auto !min-w-0 flex-wrap" />
        <p className="ml-auto text-xs font-semibold text-muted" aria-live="polite">
          {stats.events} event{stats.events === 1 ? "" : "s"}
          {stats.going > 0 && ` · ${stats.going} going`}
          {stats.reminders > 0 && ` · ${stats.reminders} reminder${stats.reminders === 1 ? "" : "s"}`}
          {stats.plans > 0 && ` · ${stats.plans} plan${stats.plans === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div>
          <div key={`${y}-${m}`} className={cn("overflow-hidden rounded-3xl border border-line bg-surface shadow-card", dir.current > 0 ? "month-next" : dir.current < 0 ? "month-prev" : "")}>
            <div className="grid grid-cols-7 border-b border-line bg-raised/60 text-center text-[11px] font-bold uppercase tracking-wide text-muted" aria-hidden="true">
              {WEEKDAYS.map((w) => <span key={w} className="py-2">{w}</span>)}
            </div>
            {rows.map(({ week, segments, lanes }, wi) => {
              const caps = [LANES_NARROW, LANES_WIDE];
              const shown = Math.min(lanes, caps[1]);
              return (
                <div key={wi} className={cn("grid [--bar:1.3rem] sm:[--bar:1.6rem]", wi > 0 && "border-t border-line", dir.current === 0 && "rise")} style={{ ["--i" as string]: wi, gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gridTemplateRows: `1.9rem repeat(${shown}, var(--bar)) auto` }}>
                  {week.map((d, c) => {
                    const inMonth = ymOf(d).m === m;
                    const n = eventsOnDay(list, d).length;
                    return (
                      <button
                        key={d}
                        onClick={() => onState({ y, m, day: d })}
                        aria-label={`${dayLabel(d)}, ${n === 0 ? "nothing on" : `${n} event${n === 1 ? "" : "s"}`}${d === today ? ", today" : ""}`}
                        aria-pressed={d === day}
                        style={{ gridColumn: c + 1, gridRow: "1 / -1" }}
                        className={cn("flex min-h-[5.5rem] items-start justify-between px-1 pt-1 text-left sm:min-h-[7rem]", c > 0 && "border-l border-line", d === day ? "bg-lime/15" : "hover:bg-raised/60", !inMonth && "opacity-45")}
                      >
                        <span className={cn("grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-bold", d === today ? "bg-lime text-ink" : d === day && "ring-2 ring-lime")}>{dateNum(d)}</span>
                        {bellDays.has(d) && <Bell size={11} className="mr-0.5 mt-1 text-lime" aria-hidden="true" />}
                      </button>
                    );
                  })}
                  {segments.filter((s) => s.lane < shown).map((s) => (
                    <Bar key={`${s.event.id}-${wi}`} s={s} now={now} onPick={() => onState({ y, m, day: day >= week[s.from] && day <= week[s.to] ? day : week[s.from] })} />
                  ))}
                  {Array.from({ length: 7 }, (_, c) => {
                    const hidden = segments.filter((s) => s.lane >= shown && s.from <= c && s.to >= c).length;
                    return hidden > 0 ? (
                      <button key={c} onClick={() => onState({ y, m, day: week[c] })} style={{ gridColumn: c + 1, gridRow: 2 + shown }} className="relative z-10 mx-0.5 truncate rounded-full bg-raised px-1 py-0.5 text-center text-[10px] font-bold text-muted hover:text-fg" aria-label={`${hidden} more on ${dayLabel(week[c])}`}>
                        +{hidden}
                      </button>
                    ) : null;
                  })}
                </div>
              );
            })}
          </div>

          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-muted">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#7c3aed" }} /> Your own</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#db2777" }} /> A friend&apos;s</span>
            <span className="inline-flex items-center gap-1"><ChevronRight size={12} /> Carries on</span>
            <span className="inline-flex items-center gap-1"><Check size={12} strokeWidth={3} /> Going</span>
            <span className="inline-flex items-center gap-1"><Bell size={12} /> Reminder</span>
          </p>
        </div>

        <section aria-label={dayLabel(day)} className="space-y-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading text-lg font-bold">{day === today ? "Today" : dayShort(day)}<span className="ml-2 text-sm font-semibold text-muted">{selected.length} event{selected.length === 1 ? "" : "s"}</span></h3>
            <button onClick={() => setComposer({})} className="text-xs font-bold text-lime underline">Add on this day</button>
          </div>
          {selected.length === 0 ? (
            <p className="rounded-3xl border-2 border-dashed border-line p-6 text-center text-sm text-muted">Nothing on this day. Add your own plan, or pick another day.</p>
          ) : (
            <ul key={day} className="space-y-3">
              {selected.map((e, i) => (
                <AgendaCard i={i} key={e.id} e={e} day={day} now={now} onOpen={() => onOpen(e.id)} onEdit={() => setComposer({ event: e })} onToast={onToast} />
              ))}
            </ul>
          )}
        </section>
      </div>

      {composer && (
        <EventComposer
          event={composer.event}
          day={dayStart(day)}
          onClose={() => setComposer(null)}
          onDone={(id, deleted) => {
            setComposer(null);
            void id;
            void deleted;
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
