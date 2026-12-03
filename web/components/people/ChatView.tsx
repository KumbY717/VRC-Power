"use client";

import { FEATURES } from "@/lib/features";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Home, Plus, Send } from "lucide-react";
import ChatMessage from "./ChatMessage";
import { Attach, AttachMenu, CreditsSheet, EventPicker, MomentPicker, PlacePicker, StationPicker } from "./ChatSheets";
import Avatar from "@/components/shared/Avatar";
import { callApi } from "@/lib/api";
import type { ChatKind, MessageDto, ThreadHead, ThreadViewDto } from "@/lib/appTypes";
import { eventDay } from "@/lib/eventInfo";
import { usePeople } from "@/lib/people";
import { memoryToJpeg } from "@/lib/photo";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/cn";

const POLL_MS = 4_000;

/** One conversation: messages, and a bar to write, or to send a picture, a moment, credits, an event, a place or a power bank station. */
export default function ChatView({
  chatKey,
  onBack,
  onToast,
  onEvent,
  onPlace,
  onStation,
}: {
  chatKey: string;
  onBack: () => void;
  onToast: (m: string) => void;
  onEvent: (id: string) => void;
  onPlace: (id: string) => void;
  onStation: (id: string) => void;
}) {
  const people = usePeople();
  const { refresh } = useApp();
  const [head, setHead] = useState<ThreadHead | null>(null);
  const [msgs, setMsgs] = useState<MessageDto[]>([]);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"attach" | Attach | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // stay at the bottom while new messages come in, unless the person scrolled up
  const last = useRef(0);
  const file = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const old = useRef<Set<string>>(new Set()); // what was there when the chat opened: only later arrivals pop in
  const opened = useRef(false);
  const reloadChats = people.reloadChats;

  const merge = useCallback((incoming: MessageDto[]) => {
    if (!incoming.length) return;
    setMsgs((cur) => {
      const have = new Set(cur.map((m) => m.id));
      const add = incoming.filter((m) => !have.has(m.id));
      if (!add.length) return cur;
      const next = [...cur, ...add].sort((a, b) => a.at - b.at);
      last.current = next[next.length - 1].at;
      return next;
    });
  }, []);

  const load = useCallback(
    async (initial: boolean) => {
      const r = await callApi<ThreadViewDto>(`/api/chat/thread?key=${encodeURIComponent(chatKey)}${!initial && last.current ? `&after=${last.current}` : ""}`);
      if (!alive.current) return;
      if (!r.ok) {
        if (initial) setError(r.message);
        return;
      }
      setError("");
      if (initial) {
        setHead(r.data.thread);
        old.current = new Set(r.data.messages.map((m) => m.id));
        opened.current = true;
      }
      merge(r.data.messages);
      if (r.data.messages.some((m) => !m.mine) || initial) void reloadChats();
    },
    [chatKey, merge, reloadChats]
  );

  useEffect(() => {
    alive.current = true;
    setMsgs([]);
    setHead(null);
    last.current = 0;
    old.current = new Set();
    opened.current = false;
    stick.current = true;
    void load(true);
    const t = setInterval(() => document.visibilityState === "visible" && void load(false), POLL_MS);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [chatKey, load]);

  useEffect(() => {
    if (stick.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [msgs]);

  async function post(kind: ChatKind, extra: Record<string, unknown> = {}): Promise<string | null> {
    const r = await callApi<{ message: MessageDto }>("/api/chat/send", { key: chatKey, kind, ...extra });
    if (!r.ok) return r.message;
    stick.current = true;
    merge([r.data.message]);
    void reloadChats();
    return null;
  }

  async function sendText(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const err = await post("text", { text: t });
    setBusy(false);
    if (err) onToast(err);
    else setText("");
  }

  async function share(kind: "event" | "place" | "station" | "moment", refId: string) {
    setSheet(null);
    const err = await post(kind, { refId });
    if (err) onToast(err);
  }

  async function sendPhoto(f: File) {
    setBusy(true);
    try {
      const blob = await memoryToJpeg(f);
      const form = new FormData();
      form.set("key", chatKey);
      form.set("photo", blob, "picture.jpg");
      const res = await fetch("/api/chat/photo", { method: "POST", body: form, credentials: "same-origin", cache: "no-store" });
      const body = (await res.json().catch(() => null)) as { message?: MessageDto; error?: { message?: string } } | null;
      if (!res.ok || !body?.message) onToast(body?.error?.message ?? "Couldn't send that picture.");
      else {
        stick.current = true;
        merge([body.message]);
        void reloadChats();
      }
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Couldn't send that picture.");
    } finally {
      setBusy(false);
    }
  }

  function pickAttach(a: Attach) {
    if (a === "photo") {
      setSheet(null);
      file.current?.click();
    } else setSheet(a);
  }

  const family = head?.kind === "family";
  const rows: React.ReactNode[] = [];
  let day = "";
  for (const m of msgs) {
    const d = eventDay(m.at);
    if (d !== day) {
      day = d;
      rows.push(<li key={`d${m.id}`} className="py-1 text-center text-[11px] font-bold uppercase tracking-wide text-muted">{d}</li>);
    }
    rows.push(<ChatMessage key={m.id} m={m} showName={!!family} onEvent={onEvent} onPlace={onPlace} onStation={onStation} onZoom={setZoom} onProfile={people.openProfile} fresh={opened.current && !old.current.has(m.id)} />);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-line px-3 py-3">
        <button onClick={onBack} aria-label="Back to chats" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised hover:text-lime md:hidden"><ArrowLeft size={18} /></button>
        {head ? (
          <button onClick={() => !family && people.openProfile(head.id)} disabled={family} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={family ? head.name : `Open ${head.name}'s profile`}>
            {family ? <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime text-ink"><Home size={18} /></span> : <Avatar id={head.tone} size={40} />}
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-heading text-lg font-bold">{head.name}</span>
              <span className="block truncate text-xs text-muted">{family ? "Family chat" : head.kin ? "Family" : head.tag ? `@${head.tag}` : "Friend"}</span>
            </span>
          </button>
        ) : (
          <span className="flex-1 text-sm text-muted">{error || "Loading…"}</span>
        )}
      </header>

      <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-live="polite">
        {head && msgs.length === 0 && (
          <p className="mx-auto mt-10 max-w-xs rounded-2xl bg-raised/60 p-5 text-center text-sm text-muted">
            {family ? "Say hello to your family. Everyone in the family sees this chat." : `Say hello to ${head.name}. You can send pictures, moments, events, places${FEATURES.powerBanks ? ", power bank stations" : ""}${FEATURES.payments && head.kind === "dm" ? " and credits" : ""}.`}
          </p>
        )}
        <ul className="space-y-2">{rows}</ul>
      </div>

      <form onSubmit={sendText} className="flex items-end gap-2 border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <button type="button" onClick={() => setSheet("attach")} disabled={!head} aria-label="Send something else" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-raised text-lime hover:brightness-110 disabled:opacity-50"><Plus size={22} strokeWidth={2.6} /></button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message"
          aria-label="Message"
          maxLength={1000}
          disabled={!head}
          className="h-11 min-w-0 flex-1 rounded-full border-2 border-line bg-bg px-4 text-sm outline-none focus:border-lime"
        />
        <button disabled={!text.trim() || busy || !head} aria-label="Send" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full bg-lime text-ink hover:brightness-105 disabled:opacity-50")}><Send size={18} /></button>
      </form>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void sendPhoto(f); }} />

      {sheet === "attach" && <AttachMenu onPick={pickAttach} onClose={() => setSheet(null)} canSendCredits={FEATURES.payments && head?.kind === "dm"} />}
      {sheet === "event" && <EventPicker family={!!family} onPick={(id) => void share("event", id)} onClose={() => setSheet(null)} />}
      {sheet === "place" && <PlacePicker onPick={(id) => void share("place", id)} onClose={() => setSheet(null)} />}
      {sheet === "station" && <StationPicker onPick={(id) => void share("station", id)} onClose={() => setSheet(null)} />}
      {sheet === "moment" && <MomentPicker onPick={(id) => void share("moment", id)} onClose={() => setSheet(null)} />}
      {sheet === "credits" && head && (
        <CreditsSheet
          name={head.name}
          onClose={() => setSheet(null)}
          onSend={async (amount, note) => {
            const err = await post("credits", { amount, text: note });
            if (!err) {
              setSheet(null);
              void refresh();
              onToast(`Sent $${amount.toFixed(2)} to ${head.name}`);
            }
            return err;
          }}
        />
      )}
      {zoom && (
        <div className="anim-fade fixed inset-0 z-[85] grid cursor-zoom-out place-items-center bg-black/85 p-4" onClick={() => setZoom(null)} role="dialog" aria-label="Picture">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="A picture sent in the chat" className="max-h-full max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </div>
  );
}
