"use client";

import { SlideSwap, SlidingTabs } from "@/components/shared/Motion";
import { useEffect, useState } from "react";
import { Home, MessageCircle, UserPlus } from "lucide-react";
import ChatView from "./ChatView";
import FamilyPanel from "./FamilyPanel";
import FriendsPanel from "./FriendsPanel";
import Avatar from "@/components/shared/Avatar";
import type { MessageDto, ThreadDto } from "@/lib/appTypes";
import { eventDay, eventTime } from "@/lib/eventInfo";
import { PeopleRequest, PeopleSection, usePeople } from "@/lib/people";
import { useMedia } from "@/lib/useMedia";
import { cn } from "@/lib/cn";

function preview(m: MessageDto): string {
  const who = m.mine ? "You: " : "";
  switch (m.kind) {
    case "text": return who + m.text;
    case "photo": return `${who}Picture`;
    case "moment": return `${who}Moment`;
    case "credits": return m.mine ? `You sent $${(m.amount ?? 0).toFixed(2)}` : `Sent you $${(m.amount ?? 0).toFixed(2)}`;
    case "event": return `${who}Event: ${m.card?.title ?? ""}`;
    case "place": return `${who}Place: ${m.card?.title ?? ""}`;
    default: return `${who}Power bank station`;
  }
}
const stamp = (ms: number) => (eventDay(ms) === eventDay(Date.now()) ? eventTime(ms) : eventDay(ms));

function ThreadRow({ t, active, onClick }: { t: ThreadDto; active: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} aria-current={active ? "true" : undefined} className={cn("flex w-full items-center gap-3 rounded-2xl p-3 text-left", active ? "bg-lime/15" : "hover:bg-raised/70")}>
        {t.kind === "family" ? <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-lime text-ink"><Home size={22} /></span> : <Avatar id={t.tone} size={48} />}
        <span className="min-w-0 flex-1 leading-tight">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate font-bold">{t.name}{t.kind === "family" && <span className="ml-1.5 text-xs font-semibold text-muted">family chat</span>}</span>
            {t.last && <span className="shrink-0 text-[11px] text-muted">{stamp(t.last.at)}</span>}
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className={cn("truncate text-sm", t.unread ? "font-bold" : "text-muted")}>{t.last ? preview(t.last) : t.kin ? "Family" : "Say hello"}</span>
            {t.unread > 0 && <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-lime px-1.5 text-[11px] font-bold text-ink" aria-label={`${t.unread} unread`}>{t.unread > 9 ? "9+" : t.unread}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

/**
 * The People tab: chats with friends and the family, the friends list (tag, requests, following), and the family.
 * On a big screen the chat sits beside the list; on a phone a chat takes the whole screen.
 */
export default function PeopleScreen({
  request,
  active,
  onToast,
  onOpenTarget,
  onStation,
}: {
  request: PeopleRequest | null;
  /** this tab is the one on show */
  active: boolean;
  onToast: (m: string) => void;
  onOpenTarget: (kind: "event" | "place", id: string) => void;
  onStation: (id: string) => void;
}) {
  const people = usePeople();
  const wide = useMedia("(min-width: 768px)");
  const [section, setSection] = useState<PeopleSection>("chats");
  const [chat, setChat] = useState<string | null>(null);
  const [friendsTab, setFriendsTab] = useState(request?.tab ?? "friends");

  useEffect(() => {
    if (!request) return;
    setSection(request.section);
    if (request.tab) setFriendsTab(request.tab);
    setChat(request.chat ?? null);
  }, [request?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const immersive = active && section === "chats" && chat !== null && !wide;
  const { setImmersive } = people;
  useEffect(() => {
    setImmersive(immersive);
    return () => setImmersive(false);
  }, [immersive, setImmersive]);

  const threads = people.chats?.threads ?? [];
  const famInvites = people.family?.invites.length ?? 0;
  const tabs: { id: PeopleSection; label: string; badge: number }[] = [
    { id: "chats", label: "Chats", badge: people.chatUnread },
    { id: "friends", label: "Friends", badge: people.waiting },
    { id: "family", label: "Family", badge: famInvites },
  ];
  const openChat = (key: string) => { setSection("chats"); setChat(key); };

  const chatPane = chat ? (
    <ChatView key={chat} chatKey={chat} onBack={() => setChat(null)} onToast={onToast} onEvent={(id) => onOpenTarget("event", id)} onPlace={(id) => onOpenTarget("place", id)} onStation={onStation} />
  ) : (
    <div className="hidden h-full place-items-center p-8 text-center md:grid">
      <div className="max-w-xs space-y-2 text-muted">
        <MessageCircle size={36} className="mx-auto text-lime" />
        <p className="font-heading text-lg font-bold text-fg">Pick a chat</p>
        <p className="text-sm">Send messages, pictures, moments, events, places, power bank stations and credits to your friends and family.</p>
      </div>
    </div>
  );

  return (
    <div className="absolute inset-0 flex flex-col">
      {!immersive && (
        <div className="shrink-0 space-y-3 px-4 pb-2 pt-[max(1.5rem,env(safe-area-inset-top))]">
          <div className="mx-auto flex max-w-6xl items-end justify-between gap-3">
            <div>
              <h1 className="font-heading text-3xl font-bold">People</h1>
              <p className="text-sm text-muted">Chat, share and send credits to friends and family.</p>
            </div>
          </div>
          <div className="mx-auto max-w-6xl">
            <SlidingTabs
              variant="pill"
              label="People sections"
              value={section}
              onChange={setSection}
              items={tabs.map((t) => ({
                id: t.id,
                label: (
                  <>
                    {t.label}
                    {t.badge > 0 && <span className={cn("grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold leading-none transition-colors", section === t.id ? "bg-ink text-lime" : "bg-bad text-ink")} aria-label={`${t.badge} new`}>{t.badge > 9 ? "9+" : t.badge}</span>}
                  </>
                ),
              }))}
            />
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1">
        <SlideSwap fill index={section === "chats" ? 0 : section === "friends" ? 1 : 2}>
          {[
          (
          <div key="chats" className={cn("mx-auto grid h-full max-w-6xl md:grid-cols-[22rem_minmax(0,1fr)] md:gap-4 md:px-4", !immersive && "md:pb-24")}>
            <div className={cn("min-h-0 overflow-y-auto px-3 pb-36 pt-1 md:px-0 md:pb-4", chat && "hidden md:block")}>
              {people.chats && threads.length === 0 ? (
                <div className="m-3 space-y-3 rounded-3xl border-2 border-dashed border-line p-6 text-center text-sm text-muted">
                  <UserPlus size={30} className="mx-auto text-lime" />
                  <p>No chats yet. Add a friend with their friend tag, then message them here.</p>
                  <button onClick={() => setSection("friends")} className="rounded-full bg-lime px-5 py-2.5 text-sm font-bold text-ink">Add friends</button>
                </div>
              ) : (
                <ul className="stagger space-y-0.5">{threads.map((t) => <ThreadRow key={t.key} t={t} active={t.key === chat} onClick={() => setChat(t.key)} />)}</ul>
              )}
              {!people.chats && <p className="p-4 text-sm text-muted">Loading…</p>}
            </div>
            <div className={cn("min-h-0 overflow-hidden md:rounded-3xl md:border md:border-line md:bg-surface", !chat && "hidden md:block")}>{chatPane}</div>
          </div>
          ),
          (
          <div key="friends" className="h-full overflow-y-auto px-4 pb-36 pt-3">
            <div className="mx-auto max-w-2xl">
              <FriendsPanel key={friendsTab} start={friendsTab} onToast={onToast} onMessage={(id) => openChat(`u:${id}`)} />
            </div>
          </div>
          ),
          (
          <div key="family" className="h-full overflow-y-auto px-4 pb-36 pt-3">
            <div className="mx-auto max-w-2xl">
              <FamilyPanel onToast={onToast} onOpenEvent={(id) => onOpenTarget("event", id)} onChat={openChat} />
            </div>
          </div>
          ),
          ]}
        </SlideSwap>
      </div>
    </div>
  );
}
