"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Check, Home, LogOut, MessageCircle, Pencil, Plus, ShieldCheck, UserPlus, Wallet, X } from "lucide-react";
import Avatar from "@/components/shared/Avatar";
import EventComposer from "@/components/events/EventComposer";
import type { FamilyDto, FamilyLogDto } from "@/lib/appTypes";
import { eventDay, eventTime } from "@/lib/eventInfo";
import { ago, useEvents } from "@/lib/events";
import { usePeople } from "@/lib/people";
import { useApp, useNow } from "@/lib/store";
import { cn } from "@/lib/cn";

const money = (n: number) => `$${n.toFixed(2)}`;

function logText(l: FamilyLogDto): string {
  switch (l.kind) {
    case "deposit": return `${l.who} added ${money(l.amount)} to the pool`;
    case "withdraw": return `${l.who} used ${money(l.amount)} from the pool`;
    case "join": return `${l.who} joined the family`;
    case "leave": return `${l.who} left the family`;
    default: return `${l.who} was removed`;
  }
}

/** Move credits in or out of the pool. Only cash credits you bought can go in. */
function PoolForm({ mode, family, onDone, onToast }: { mode: "deposit" | "withdraw"; family: FamilyDto; onDone: () => void; onToast: (m: string) => void }) {
  const { familyAct } = usePeople();
  const { cash, refresh } = useApp();
  const [amount, setAmount] = useState("2");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const n = Number(amount);
  const max = mode === "deposit" ? cash : family.pool;
  const valid = Number.isFinite(n) && n >= 0.5 && n <= 200 && Math.round(n * 100) / 100 === n;
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const r = await familyAct({ action: mode, amount: n });
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    void refresh();
    onToast(mode === "deposit" ? `Added ${money(n)} to the family pool` : `${money(n)} moved to your wallet`);
    onDone();
  }
  return (
    <form onSubmit={go} className="space-y-3 rounded-2xl bg-raised/70 p-3">
      <p className="text-sm font-bold">{mode === "deposit" ? "Add credits to the pool" : "Use credits from the pool"}</p>
      <div className="flex flex-wrap items-center gap-2">
        {[1, 2, 5, 10].map((v) => (
          <button key={v} type="button" onClick={() => { setAmount(String(v)); setError(""); }} aria-pressed={n === v} className={cn("rounded-full border-2 px-3.5 py-1.5 text-sm font-bold", n === v ? "border-lime bg-lime text-ink" : "border-line hover:border-lime")}>${v}</button>
        ))}
        <input value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} inputMode="decimal" aria-label="Amount in dollars" className="w-24 rounded-full border-2 border-line bg-bg px-3 py-1.5 text-sm font-bold outline-none focus:border-lime" />
      </div>
      <p className="text-xs text-muted">{mode === "deposit" ? `You have ${money(cash)} in cash credits to add. Promo credits can't be shared.` : `The pool has ${money(family.pool)}. Credits you take go to your own wallet.`}</p>
      {valid && n > max && <p role="alert" className="text-xs font-semibold text-bad">That's more than {money(max)}.</p>}
      {error && <p role="alert" className="text-xs font-semibold text-bad">{error}</p>}
      <div className="flex gap-2">
        <button disabled={!valid || n > max || busy} className="flex-1 rounded-full bg-lime py-2.5 text-sm font-bold text-ink disabled:opacity-50">{busy ? "…" : mode === "deposit" ? `Add ${valid ? money(n) : ""}` : `Take ${valid ? money(n) : ""}`}</button>
        <button type="button" onClick={onDone} className="rounded-full border-2 border-line px-4 py-2.5 text-sm font-bold hover:border-lime">Cancel</button>
      </div>
    </form>
  );
}

/** Make a family, or manage yours: members, the shared credit pool, family plans and the family chat. */
export default function FamilyPanel({ onToast, onOpenEvent, onChat }: { onToast: (m: string) => void; onOpenEvent: (id: string) => void; onChat: (key: string) => void }) {
  const people = usePeople();
  const { family: fs, familyAct } = people;
  const { personal } = useEvents();
  const now = useNow(60_000);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pool, setPool] = useState<"deposit" | "withdraw" | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"leave" | "close" | null>(null);
  const [plan, setPlan] = useState(false);
  const fam = fs?.family ?? null;

  const plans = useMemo(() => personal.filter((e) => e.personal?.visibility === "family" && e.endsAt > now).sort((a, b) => a.startsAt - b.startsAt), [personal, now]);
  const invitable = useMemo(() => {
    const taken = new Set(fam?.members.map((m) => m.id) ?? []);
    return (people.state?.friends ?? []).filter((f) => !taken.has(f.id));
  }, [people.state, fam]);

  async function run(body: Record<string, unknown>, done?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    const r = await familyAct(body);
    setBusy(false);
    if (!r.ok) setError(r.reason);
    else if (done) onToast(done);
    return r.ok;
  }

  if (!fs) return <p className="text-sm text-muted">Loading…</p>;

  const invites = fs.invites.length > 0 && (
    <section aria-label="Family invites" className="space-y-2">
      <h3 className="font-heading text-lg font-bold">Invites</h3>
      <ul className="stagger space-y-2">
        {fs.invites.map((i) => (
          <li key={i.familyId} className="flex items-center gap-3 rounded-2xl bg-raised/70 p-3">
            <Avatar id={i.from.tone} size={40} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-bold">{i.name} family</span>
              <span className="block truncate text-xs text-muted">{i.from.name} invited you · {i.members} member{i.members === 1 ? "" : "s"}</span>
            </span>
            <button onClick={() => void run({ action: "respond", familyId: i.familyId, accept: true }, "Welcome to the family")} disabled={!!fam || busy} aria-label={`Join ${i.name}`} className="grid h-10 w-10 place-items-center rounded-full bg-lime text-ink disabled:opacity-40"><Check size={18} strokeWidth={3} /></button>
            <button onClick={() => void run({ action: "respond", familyId: i.familyId, accept: false })} disabled={busy} aria-label={`Decline ${i.name}`} className="grid h-10 w-10 place-items-center rounded-full bg-raised text-muted hover:text-fg"><X size={18} /></button>
          </li>
        ))}
      </ul>
      {fam && <p className="text-xs text-muted">Leave your current family to join another.</p>}
    </section>
  );

  if (!fam) {
    return (
      <div className="space-y-5">
        {invites}
        <section className="space-y-4 rounded-3xl bg-lime p-5 text-ink shadow-card">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-ink text-lime"><Home size={24} /></span>
          <h3 className="font-heading text-2xl font-bold">Start a family</h3>
          <ul className="space-y-1.5 text-sm font-semibold">
            <li className="flex gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0" /> Family members are friends automatically. You see each other&apos;s plans and who&apos;s going where.</li>
            <li className="flex gap-2"><Wallet size={16} className="mt-0.5 shrink-0" /> A shared credit pool. Anyone can add credits, anyone can use them.</li>
            <li className="flex gap-2"><MessageCircle size={16} className="mt-0.5 shrink-0" /> A family chat, and a family calendar of shared plans.</li>
            <li className="flex gap-2"><CalendarDays size={16} className="mt-0.5 shrink-0" /> Anything you mark &quot;Only me&quot; stays private.</li>
          </ul>
          <form onSubmit={(e) => { e.preventDefault(); void run({ action: "create", name: name.trim() }, "Family created. Invite your people."); }} className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Family name, like Moyo" aria-label="Family name" className="min-w-0 flex-1 rounded-full border-2 border-ink/30 bg-white/70 px-4 py-3 text-sm font-semibold outline-none focus:border-ink" />
            <button disabled={busy || name.trim().length < 2} className="rounded-full bg-ink px-5 text-sm font-bold text-lime disabled:opacity-50">Create</button>
          </form>
        </section>
        {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
      </div>
    );
  }

  const owner = fam.me === "owner";
  return (
    <div className="space-y-5">
      {invites}
      <section className="space-y-3 rounded-3xl bg-lime p-5 text-ink shadow-card" aria-label="Your family">
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-lime"><Home size={24} /></span>
          <div className="min-w-0 flex-1 leading-tight">
            {renaming !== null ? (
              <form onSubmit={(e) => { e.preventDefault(); void run({ action: "rename", name: renaming }).then((ok) => ok && setRenaming(null)); }} className="flex gap-2">
                <input value={renaming} onChange={(e) => setRenaming(e.target.value)} maxLength={30} aria-label="Family name" autoFocus className="min-w-0 flex-1 rounded-full border-2 border-ink/30 bg-white/70 px-3 py-1.5 text-sm font-bold outline-none" />
                <button className="rounded-full bg-ink px-3 text-xs font-bold text-lime">Save</button>
              </form>
            ) : (
              <h3 className="flex items-center gap-2 font-heading text-2xl font-bold">{fam.name} family {owner && <button onClick={() => setRenaming(fam.name)} aria-label="Rename the family" className="grid h-7 w-7 place-items-center rounded-full bg-ink/10 hover:bg-ink/20"><Pencil size={13} /></button>}</h3>
            )}
            <p className="text-sm font-semibold">{fam.members.filter((m) => m.status === "active").length} member{fam.members.filter((m) => m.status === "active").length === 1 ? "" : "s"}{owner ? " · you're the owner" : ""}</p>
          </div>
        </div>
        <button onClick={() => onChat(`f:${fam.id}`)} className="flex w-full items-center justify-center gap-2 rounded-full bg-ink py-3 text-sm font-bold text-lime"><MessageCircle size={16} /> Open family chat</button>
      </section>
      {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}

      <section aria-label="Members" className="space-y-2">
        <h3 className="font-heading text-lg font-bold">Members</h3>
        <ul className="stagger space-y-2">
          {fam.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-raised/60 p-3">
              <button onClick={() => people.openProfile(m.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open ${m.name}'s profile`}>
                <Avatar id={m.tone} size={40} />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate font-bold">{m.name}{m.id === people.state?.me.id ? " (you)" : ""}</span>
                  <span className="block text-xs text-muted">{m.status === "invited" ? "Invited, waiting" : m.role === "owner" ? "Owner" : "Member"}</span>
                </span>
              </button>
              {owner && m.id !== people.state?.me.id && (
                <button onClick={() => void run({ action: "remove", id: m.id })} disabled={busy} aria-label={m.status === "invited" ? `Cancel the invite to ${m.name}` : `Remove ${m.name}`} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-muted hover:text-bad"><X size={16} /></button>
              )}
            </li>
          ))}
        </ul>
        {owner && (
          <details className="rounded-2xl bg-raised/40 p-3">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold"><UserPlus size={16} className="text-lime" /> Invite a friend</summary>
            {invitable.length === 0 ? (
              <p className="mt-2 text-sm text-muted">All your friends are already here. Add more friends first.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {invitable.map((f) => (
                  <li key={f.id} className="flex items-center gap-3">
                    <Avatar id={f.tone} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{f.name}</span>
                    <button onClick={() => void run({ action: "invite", id: f.id }, `Invite sent to ${f.name}`)} disabled={busy} className="rounded-full bg-lime px-3.5 py-1.5 text-xs font-bold text-ink disabled:opacity-50">Invite</button>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
      </section>

      <section aria-label="Family credits" className="space-y-3 rounded-3xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="leading-tight">
            <h3 className="flex items-center gap-2 font-heading text-lg font-bold"><Wallet size={18} className="text-lime" /> Family credits</h3>
            <p className="text-xs text-muted">Shared by everyone in the family.</p>
          </div>
          <p className="font-heading text-3xl font-bold">{money(fam.pool)}</p>
        </div>
        {pool ? (
          <PoolForm mode={pool} family={fam} onDone={() => setPool(null)} onToast={onToast} />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setPool("deposit")} className="flex items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink"><Plus size={16} strokeWidth={3} /> Add credits</button>
            <button onClick={() => setPool("withdraw")} disabled={fam.pool <= 0} className="rounded-full border-2 border-line py-3 text-sm font-bold hover:border-lime disabled:opacity-50">Use credits</button>
          </div>
        )}
        {fam.log.length > 0 && (
          <ul className="space-y-1.5 border-t border-line pt-3 text-xs">
            {fam.log.slice(0, 6).map((l) => (
              <li key={l.id} className="flex justify-between gap-3"><span className="min-w-0 truncate font-semibold">{logText(l)}</span><span className="shrink-0 text-muted">{ago(l.at, now)}</span></li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Family plans" className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-heading text-lg font-bold">Family plans</h3>
          <button onClick={() => setPlan(true)} className="inline-flex items-center gap-1 text-sm font-bold text-lime underline"><Plus size={14} /> Add a plan</button>
        </div>
        {plans.length === 0 ? (
          <p className="rounded-2xl border-2 border-dashed border-line p-5 text-center text-sm text-muted">No family plans yet. Add one and everyone sees it on their calendar.</p>
        ) : (
          <ul className="stagger space-y-2">
            {plans.map((e) => (
              <li key={e.id}>
                <button onClick={() => onOpenEvent(e.id)} className="flex w-full items-center gap-3 rounded-2xl bg-raised/60 px-3 py-2.5 text-left hover:bg-raised">
                  <CalendarDays size={18} className="shrink-0 text-lime" />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-sm font-bold">{e.title}</span>
                    <span className="block truncate text-xs text-muted">{eventDay(e.startsAt)}, {eventTime(e.startsAt)}{e.personal && !e.personal.mine ? ` · ${e.personal.owner}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2 rounded-2xl bg-raised/50 p-4 text-sm text-muted">
        <p className="font-bold text-fg">What the family shares</p>
        <p>Members count as friends: you see each other&apos;s &quot;friends&quot; and family plans and who is going where, and you can send each other anything in chat. Plans marked &quot;Only me&quot; stay private.</p>
      </section>

      <section className="space-y-2">
        {confirm ? (
          <div className="space-y-2 rounded-2xl border-2 border-bad p-4">
            <p className="text-sm font-bold">{confirm === "leave" ? "Leave this family?" : "Close the family for everyone?"}</p>
            <p className="text-xs text-muted">{confirm === "leave" ? "You'll stop seeing family plans and the family chat. Credits in the pool stay with the family." : "The family chat is deleted and any credits left in the pool are paid back to you."}</p>
            <div className="flex gap-2">
              <button onClick={() => void run({ action: confirm === "leave" ? "leave" : "close" }, confirm === "leave" ? "You left the family" : "Family closed").then(() => setConfirm(null))} disabled={busy} className="flex-1 rounded-full bg-bad py-2.5 text-sm font-bold text-ink">{confirm === "leave" ? "Leave" : "Close family"}</button>
              <button onClick={() => setConfirm(null)} className="rounded-full border-2 border-line px-4 py-2.5 text-sm font-bold">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setConfirm("leave")} className="inline-flex items-center gap-2 rounded-full border-2 border-line px-4 py-2.5 text-sm font-bold text-muted hover:border-bad hover:text-bad"><LogOut size={15} /> Leave family</button>
            {owner && <button onClick={() => setConfirm("close")} className="rounded-full border-2 border-line px-4 py-2.5 text-sm font-bold text-muted hover:border-bad hover:text-bad">Close family</button>}
          </div>
        )}
      </section>

      {plan && <EventComposer defaultVisibility="family" onClose={() => setPlan(false)} onDone={() => setPlan(false)} onToast={onToast} />}
    </div>
  );
}
