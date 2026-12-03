"use client";

import { useMemo } from "react";
import { ArrowUpRight, Banknote, CalendarDays, Clock, Lightbulb, MapPin, PiggyBank, Plus, Timer, TrendingDown, TrendingUp, Zap } from "lucide-react";
import Mascot from "@/components/shared/Mascot";
import { useAccount } from "@/lib/account";
import { cn } from "@/lib/cn";
import { computeInsights } from "@/lib/insights";
import { RULES, money } from "@/lib/mock";
import { useApp, useNow } from "@/lib/store";
import { fmtDate } from "@/lib/validate";
import { Bars, SplitBar, Sparkline } from "./Charts";

const credits = (n: number) => `${n.toFixed(2)} VRC Credits`;

/** The wallet card at the top of the Account tab: the dollar balance first, the credits next to it. */
export function BalanceCard({ onTopUp, onQr }: { onTopUp: () => void; onQr: () => void }) {
  const { balance, cash, rental } = useApp();
  const { showCredits } = useAccount();
  const now = useNow(30_000);
  const enough = balance >= RULES.minBalance;
  const pct = Math.min(100, Math.round((balance / RULES.minBalance) * 100));
  const promo = Math.max(0, +(balance - cash).toFixed(2));
  const rentable = Math.floor(balance / RULES.ratePerHour);

  // an open rental is already running up a bill: show it, so the balance is never a surprise
  const live = useMemo(() => {
    if (!rental) return null;
    const ms = Math.max(0, now - rental.startedAt);
    const hrs = Math.max(1, Math.ceil(ms / 3_600_000));
    const left = Math.max(0, rental.overdueHours * 3_600_000 - ms);
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    return { cost: hrs * rental.rate, out: `${h}h ${String(m).padStart(2, "0")}m`, leftH: Math.floor(left / 3_600_000), name: rental.stationName };
  }, [rental, now]);

  return (
    <>
      <div className="rounded-3xl bg-lime p-5 text-ink shadow-card">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-bold uppercase tracking-wider opacity-80">Wallet balance</p>
          {showCredits && <span className="rounded-full bg-ink/15 px-2.5 py-1 text-xs font-bold tabular-nums">{credits(balance)}</span>}
        </div>
        <p className="font-heading text-5xl font-bold leading-tight tabular-nums">{money(balance)}</p>
        <p className="text-sm font-semibold opacity-80">
          {enough ? (rentable > 0 ? `Covers about ${rentable} hour${rentable === 1 ? "" : "s"} of rental` : "") : "Add a little to start renting"}
        </p>

        <div
          className="mt-3 h-3 overflow-hidden rounded-full bg-ink/20"
          role="progressbar"
          aria-valuenow={Math.min(balance, RULES.minBalance)}
          aria-valuemin={0}
          aria-valuemax={RULES.minBalance}
          aria-label="Progress toward the minimum rental balance"
        >
          <div className="h-full rounded-full bg-ink transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-sm font-semibold">
          {enough ? `You're above the ${money(RULES.minBalance)} minimum. Ready to rent.` : `${money(RULES.minBalance - balance)} more to reach the ${money(RULES.minBalance)} you need to rent.`}
        </p>

        {live && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-ink/12 px-3 py-2 text-sm font-semibold">
            <Timer size={16} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">
              Power bank out {live.out} · {money(live.cost)} so far
            </span>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button onClick={onTopUp} className="flex-1 rounded-full bg-ink py-3.5 text-base font-bold text-lime">
            Top up
          </button>
          <button onClick={onQr} className="flex items-center justify-center gap-2 rounded-full border-2 border-ink px-4 py-3.5 text-sm font-bold">
            <Banknote size={18} /> Pay cash
          </button>
        </div>
      </div>

      {cash + promo > 0 && (
        <div className="rounded-3xl border border-line bg-surface p-4 text-sm">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="font-bold">What your balance is made of</p>
            <p className="font-semibold tabular-nums text-muted">{money(balance)}</p>
          </div>
          <SplitBar
            format={money}
            parts={[
              { label: "Paid by you (can be refunded if unused)", value: cash, tone: "bg-lime" },
              { label: "Promo (only for VRC rentals)", value: promo, tone: "bg-sun" },
            ]}
          />
        </div>
      )}

      <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
        <span className="font-bold text-fg">How it works: </span>
        {showCredits ? "$1 is 1 VRC Credit. " : ""}Your balance can only be used on VRC rentals and purchases, and can&apos;t be withdrawn as cash. Unused money you paid in can be refunded to where it came from. Promo balance can&apos;t.
      </p>
    </>
  );
}

function Tile({ icon: Icon, label, value, hint, tone }: { icon: React.ComponentType<{ size?: number; className?: string }>; label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-3.5">
      <span className={cn("grid h-9 w-9 place-items-center rounded-xl bg-raised", tone)}>
        <Icon size={18} />
      </span>
      <p className="mt-2 font-heading text-2xl font-bold leading-tight tabular-nums">{value}</p>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
    </div>
  );
}

function Card({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-heading text-lg font-bold">{title}</h3>
        {aside && <p className="text-xs font-semibold text-muted">{aside}</p>}
      </div>
      {children}
    </section>
  );
}

/** Everything the app can tell a person about their wallet: totals, charts and a few plain-language notes. */
export default function Overview() {
  const { balance, cash, history } = useApp();
  const now = useNow(60_000);
  const ins = useMemo(() => computeInsights(history, balance, now), [history, balance, now]);
  const promo = Math.max(0, +(balance - cash).toFixed(2));
  const empty = history.length === 0;

  const weekDelta = ins.weekSpent - ins.lastWeekSpent;
  const notes: { icon: React.ComponentType<{ size?: number; className?: string }>; text: React.ReactNode }[] = [];
  if (balance < RULES.minBalance) notes.push({ icon: Plus, text: <>Add <b>{money(RULES.minBalance - balance)}</b> to reach the {money(RULES.minBalance)} you need to rent.</> });
  else notes.push({ icon: Zap, text: <>Your <b>{money(balance)}</b> covers about <b>{Math.floor(balance / RULES.ratePerHour)} hours</b> of rental at {money(RULES.ratePerHour)} an hour.</> });
  if (ins.avgRental !== null) notes.push({ icon: Clock, text: <>A rental costs you <b>{money(ins.avgRental)}</b> on average{ins.hours > 0 && ins.rentals > 0 ? <> (about {(ins.hours / ins.rentals).toFixed(1)} hours)</> : null}.</> });
  if (ins.weekSpent > 0 || ins.lastWeekSpent > 0)
    notes.push({
      icon: weekDelta > 0 ? TrendingUp : TrendingDown,
      text: weekDelta === 0 ? <>You spent <b>{money(ins.weekSpent)}</b> this week, the same as last week.</> : <>You spent <b>{money(ins.weekSpent)}</b> this week, <b>{money(Math.abs(weekDelta))}</b> {weekDelta > 0 ? "more" : "less"} than last week.</>,
    });
  if (ins.favStation) notes.push({ icon: MapPin, text: <>Your go-to station is <b>{ins.favStation.name}</b>{ins.favStation.count > 1 ? <> ({ins.favStation.count} rentals)</> : null}.</> });
  if (ins.busiestDay) notes.push({ icon: CalendarDays, text: <>You rent most on <b>{ins.busiestDay.name}s</b>.</> });
  if (ins.mix.overdue > 0) notes.push({ icon: Lightbulb, text: <>A power bank that stayed out over {RULES.overdueHours} hours cost you <b>{money(ins.mix.overdue)}</b>. Return it in time to only pay the hourly rate.</> });
  if (promo > 0) notes.push({ icon: PiggyBank, text: <><b>{money(promo)}</b> of your balance is promo. It&apos;s used first on rentals, and can&apos;t be refunded.</> });
  if (ins.lastTopup) notes.push({ icon: ArrowUpRight, text: <>Your last top-up was <b>{money(ins.lastTopup.amount)}</b> on {fmtDate(ins.lastTopup.at)}.</> });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Tile icon={Plus} label="Added" value={money(ins.added)} hint={ins.received > 0 ? `+ ${money(ins.received)} from others` : "Top-ups so far"} tone="text-lime" />
        <Tile icon={ArrowUpRight} label="Spent" value={money(ins.spent)} hint="Rentals and purchases" />
        <Tile icon={Zap} label="Rentals" value={String(ins.rentals)} hint={ins.rentals ? `${ins.hours} hour${ins.hours === 1 ? "" : "s"} of power` : "None yet"} />
        <Tile icon={Clock} label="Per rental" value={ins.avgRental === null ? "–" : money(ins.avgRental)} hint="Average cost" />
      </div>

      {empty ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-surface px-6 py-10 text-center">
          <Mascot size={84} mood="happy" />
          <p className="font-heading text-xl font-bold">Your charts start with your first rental</p>
          <p className="max-w-xs text-sm text-muted">Spending by day, how your balance moves and your favourite stations will all show up here as you use VRC Power.</p>
        </div>
      ) : (
        <>
          <Card title="Spending, last 14 days" aside={`${money(ins.daily.reduce((a, d) => a + d.value, 0))} total`}>
            <Bars data={ins.daily} format={money} label="Money spent each day over the last 14 days" />
          </Card>

          <Card title="Your balance, last 30 days" aside={`${money(ins.trendMin)} to ${money(ins.trendMax)}`}>
            <Sparkline values={ins.trend} label={`Your balance over the last 30 days, between ${money(ins.trendMin)} and ${money(ins.trendMax)}, now ${money(balance)}`} />
            <div className="flex justify-between text-xs font-semibold text-muted">
              <span>30 days ago · {money(ins.trend[0])}</span>
              <span>Now · {money(balance)}</span>
            </div>
          </Card>

          {ins.spent > 0 && (
            <Card title="Where it went" aside={`${money(ins.spent)} in all`}>
              <SplitBar
                format={money}
                parts={[
                  { label: "Rentals (hourly)", value: ins.mix.rental, tone: "bg-lime" },
                  { label: "Bought outright", value: ins.mix.purchase, tone: "bg-sky" },
                  { label: "Not returned in time", value: ins.mix.overdue, tone: "bg-bad" },
                ]}
              />
            </Card>
          )}
        </>
      )}

      <Card title="Good to know">
        <ul className="space-y-3">
          {notes.map((n, i) => (
            <li key={i} className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-raised text-lime">
                <n.icon size={16} />
              </span>
              <span className="min-w-0 flex-1 pt-1 leading-snug text-muted [&_b]:font-bold [&_b]:text-fg">{n.text}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
