// Plain numbers worked out from a person's own history, for the Overview screen. Nothing here talks to the server.

import type { TxnDto } from "./appTypes";

const TZ = "Africa/Harare";
const DAY = 86_400_000;
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const weekdayLong = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long" });
const weekdayShort = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short" });

export type DayBar = { key: string; label: string; short: string; value: number; today: boolean };

export type Insights = {
  /** money the person put in with real money (top-ups) */
  added: number;
  /** money that came from friends or the family pool */
  received: number;
  /** everything spent, rentals + purchases + overdue */
  spent: number;
  rentals: number;
  /** whole hours rented, read from each rental's note */
  hours: number;
  /** average cost of one rental, null until there is one */
  avgRental: number | null;
  /** spending split by kind */
  mix: { rental: number; purchase: number; overdue: number };
  /** spending for each of the last 14 days, oldest first */
  daily: DayBar[];
  /** the balance at the end of each of the last 30 days and now (31 numbers, oldest first) */
  trend: number[];
  trendMin: number;
  trendMax: number;
  weekSpent: number;
  lastWeekSpent: number;
  favStation: { name: string; count: number } | null;
  busiestDay: { name: string; count: number } | null;
  lastTopup: TxnDto | null;
};

const hoursOf = (t: TxnDto) => {
  const m = /(\d+)\s*hour/i.exec(t.note ?? "");
  return m ? Number(m[1]) : 0;
};

export function computeInsights(history: TxnDto[], balance: number, now: number): Insights {
  const list = [...history].sort((a, b) => b.at - a.at);

  let added = 0;
  let received = 0;
  let spent = 0;
  let rentals = 0;
  let hours = 0;
  const mix = { rental: 0, purchase: 0, overdue: 0 };
  const stations = new Map<string, number>();
  const weekdays = new Map<string, number>();
  let lastTopup: TxnDto | null = null;
  let weekSpent = 0;
  let lastWeekSpent = 0;

  for (const t of list) {
    if (t.kind === "topup" && t.amount > 0) {
      added += t.amount;
      lastTopup ??= t;
    } else if ((t.kind === "gift" || t.kind === "family") && t.amount > 0) received += t.amount;
    if (t.amount < 0) {
      const out = -t.amount;
      spent += out;
      if (t.kind === "rental") mix.rental += out;
      else if (t.kind === "purchase") mix.purchase += out;
      else if (t.kind === "overdue") mix.overdue += out;
      const age = now - t.at;
      if (age < 7 * DAY) weekSpent += out;
      else if (age < 14 * DAY) lastWeekSpent += out;
    }
    if (t.kind === "rental") {
      rentals += 1;
      hours += hoursOf(t);
      const name = t.title.split("·")[1]?.trim();
      if (name) stations.set(name, (stations.get(name) ?? 0) + 1);
      const wd = weekdayLong.format(t.at);
      weekdays.set(wd, (weekdays.get(wd) ?? 0) + 1);
    }
  }

  const top = (m: Map<string, number>, min: number) => {
    let best: { name: string; count: number } | null = null;
    m.forEach((count, name) => {
      if (count >= min && (!best || count > best.count)) best = { name, count };
    });
    return best;
  };

  // spending per day, last 14 days
  const perDay = new Map<string, number>();
  for (const t of list) if (t.amount < 0) perDay.set(dayKey.format(t.at), (perDay.get(dayKey.format(t.at)) ?? 0) - t.amount);
  const todayKey = dayKey.format(now);
  const daily: DayBar[] = [];
  for (let i = 13; i >= 0; i--) {
    const at = now - i * DAY;
    const key = dayKey.format(at);
    daily.push({ key, label: weekdayLong.format(at), short: weekdayShort.format(at).slice(0, 1), value: perDay.get(key) ?? 0, today: key === todayKey });
  }

  // balance over the last 30 days: start from now and undo every movement that came after each moment
  const trend: number[] = [];
  for (let i = 30; i >= 0; i--) {
    const at = now - i * DAY;
    let b = balance;
    for (const t of list) if (t.at > at) b -= t.amount;
    trend.push(Math.max(0, +b.toFixed(2)));
  }

  return {
    added,
    received,
    spent,
    rentals,
    hours,
    avgRental: rentals > 0 ? mix.rental / rentals : null,
    mix,
    daily,
    trend,
    trendMin: Math.min(...trend),
    trendMax: Math.max(...trend),
    weekSpent,
    lastWeekSpent,
    favStation: top(stations, 1),
    busiestDay: top(weekdays, 2),
    lastTopup,
  };
}
