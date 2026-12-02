"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle, Search, Share2, UserPlus, X } from "lucide-react";
import Avatar from "@/components/shared/Avatar";
import Tabs from "@/components/shared/Tabs";
import type { PersonDto } from "@/lib/appTypes";
import { FriendsTab, usePeople } from "@/lib/people";
import { shareText } from "@/lib/share";
import { cn } from "@/lib/cn";

function Row({ p, children, onMessage }: { p: PersonDto; children?: React.ReactNode; onMessage?: (id: string) => void }) {
  const people = usePeople();
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-raised/60 p-3">
      <button onClick={() => people.openProfile(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open ${p.name}'s profile`}>
        <Avatar id={p.tone} size={42} />
        <span className="min-w-0 leading-tight">
          <span className="block truncate font-bold">{p.name}</span>
          <span className="block truncate text-xs text-muted">{p.kin ? "Family" : p.tag ? `@${p.tag}` : ""}</span>
        </span>
      </button>
      {children}
      {onMessage && <button onClick={() => onMessage(p.id)} aria-label={`Message ${p.name}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime text-ink hover:brightness-105"><MessageCircle size={18} /></button>}
    </li>
  );
}

const empty = (text: string) => <p className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-sm text-muted">{text}</p>;

/** Your friend tag, adding friends by tag, requests, and the lists of friends, people you follow and your followers. */
export default function FriendsPanel({ start, onToast, onMessage }: { start: FriendsTab; onToast: (m: string) => void; onMessage: (id: string) => void }) {
  const people = usePeople();
  const s = people.state;
  const [tab, setTab] = useState<FriendsTab>(start);
  const [tag, setTag] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !tag.trim()) return;
    setBusy(true);
    const r = await people.addFriend({ tag: tag.trim() });
    setBusy(false);
    if (r.ok) {
      setMsg({ ok: true, text: r.note ?? "Done." });
      setTag("");
    } else setMsg({ ok: false, text: r.reason });
  }

  async function copyTag() {
    if (!s) return;
    try {
      await navigator.clipboard.writeText(s.me.tag);
      onToast("Friend tag copied");
    } catch {
      onToast("Couldn't copy. Select it and copy by hand.");
    }
  }
  async function shareTag() {
    if (!s) return;
    const r = await shareText("Add me on VRC Power", `Add me as a friend on VRC Power. My friend tag is ${s.me.tag}`);
    if (r === "copied") onToast("Copied. Paste it to a friend.");
  }

  const tabs: { id: FriendsTab; label: string }[] = [
    { id: "friends", label: `Friends${s ? ` (${s.friends.length})` : ""}` },
    { id: "requests", label: `Requests${people.waiting ? ` (${people.waiting})` : ""}` },
    { id: "following", label: `Following${s ? ` (${s.following.length})` : ""}` },
    { id: "followers", label: `Followers${s ? ` (${s.followers.length})` : ""}` },
  ];

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-3xl bg-lime p-4 text-ink shadow-card" aria-label="Your friend tag">
        <p className="text-xs font-bold uppercase tracking-wider opacity-80">Your friend tag</p>
        <p className="font-heading text-3xl font-bold leading-tight">{s ? `@${s.me.tag}` : "…"}</p>
        <p className="text-sm font-semibold">Share it so friends can find you. Only you and your friends see your tag.</p>
        <div className="flex gap-2">
          <button onClick={() => void copyTag()} disabled={!s} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-ink py-3 text-sm font-bold text-lime"><Copy size={16} /> Copy</button>
          <button onClick={() => void shareTag()} disabled={!s} className="flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-ink py-3 text-sm font-bold"><Share2 size={16} /> Share</button>
        </div>
      </section>

      <form onSubmit={add} className="space-y-2 rounded-3xl border border-line bg-surface p-4">
        <label htmlFor="friend-tag" className="flex items-center gap-2 font-heading text-lg font-bold"><UserPlus size={18} className="text-lime" /> Add a friend</label>
        <div className="flex gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border-2 border-line bg-bg px-4 focus-within:border-lime">
            <Search size={16} className="shrink-0 text-muted" />
            <input
              id="friend-tag"
              value={tag}
              onChange={(e) => { setTag(e.target.value); setMsg(null); }}
              placeholder="their tag, like tendai.4821"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"
            />
          </div>
          <button disabled={busy || !tag.trim()} className="rounded-full bg-lime px-5 text-sm font-bold text-ink disabled:opacity-50">{busy ? "…" : "Send"}</button>
        </div>
        {msg && <p role={msg.ok ? "status" : "alert"} className={cn("text-sm font-semibold", msg.ok ? "text-lime" : "text-bad")}>{msg.text}</p>}
      </form>

      <Tabs<FriendsTab> tabs={tabs} value={tab} onChange={setTab} label="Friends sections" idPrefix="friends" />
      <div role="tabpanel" id="friends-panel" aria-labelledby={`friends-${tab}`} key={tab} className="list-in space-y-3">
        {!s && <p className="text-sm text-muted">Loading…</p>}
        {s && tab === "friends" && (s.friends.length ? <ul className="stagger space-y-2">{s.friends.map((p) => <Row key={p.id} p={p} onMessage={onMessage} />)}</ul> : empty("No friends yet. Share your tag, or add someone with theirs."))}
        {s && tab === "requests" && (
          <>
            {s.incoming.length > 0 && (
              <ul className="stagger space-y-2">
                {s.incoming.map((p) => (
                  <Row key={p.id} p={p}>
                    <span className="flex shrink-0 gap-1.5">
                      <button onClick={() => void people.respond(p.id, true).then((r) => onToast(r.ok ? "You're friends now." : r.reason))} aria-label={`Accept ${p.name}`} className="grid h-10 w-10 place-items-center rounded-full bg-lime text-ink"><Check size={18} strokeWidth={3} /></button>
                      <button onClick={() => void people.respond(p.id, false)} aria-label={`Decline ${p.name}`} className="grid h-10 w-10 place-items-center rounded-full bg-raised text-muted hover:text-fg"><X size={18} /></button>
                    </span>
                  </Row>
                ))}
              </ul>
            )}
            {s.outgoing.length > 0 && (
              <>
                <p className="pt-1 text-xs font-bold uppercase tracking-wider text-muted">Waiting for them</p>
                <ul className="stagger space-y-2">
                  {s.outgoing.map((p) => (
                    <Row key={p.id} p={p}>
                      <button onClick={() => void people.unfriend(p.id)} className="shrink-0 rounded-full border-2 border-line px-3 py-1.5 text-xs font-bold hover:border-lime">Take back</button>
                    </Row>
                  ))}
                </ul>
              </>
            )}
            {s.incoming.length === 0 && s.outgoing.length === 0 && empty("No requests right now.")}
          </>
        )}
        {s && tab === "following" && (s.following.length ? <ul className="stagger space-y-2">{s.following.map((p) => <Row key={p.id} p={p}><button onClick={() => void people.follow(p.id, false).then((r) => onToast(r.ok ? `Unfollowed ${p.name}` : r.reason))} className="shrink-0 rounded-full border-2 border-line px-3 py-1.5 text-xs font-bold hover:border-lime">Unfollow</button></Row>)}</ul> : empty("You're not following anyone yet. Tap a name on a memory or review to find people."))}
        {s && tab === "followers" && (s.followers.length ? <ul className="stagger space-y-2">{s.followers.map((p) => <Row key={p.id} p={p} />)}</ul> : empty("No followers yet. Post a memory at a place or event and people can follow you."))}
      </div>
    </div>
  );
}
