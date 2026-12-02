"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ProfileSheet from "./ProfileSheet";
import { callApi } from "@/lib/api";
import type { ChatListDto, FamilyState, PeopleState } from "@/lib/appTypes";
import { FriendsTab, PeopleApi, PeopleContext, PeopleSection, Relation, Result } from "@/lib/people";

/** Loads friends, chats and the family, keeps them fresh, and hosts the profile card so any screen can open it. */
export default function PeopleProvider({
  children,
  onOpenTarget,
  onOpenPeople,
  onToast,
}: {
  children: React.ReactNode;
  /** a profile's memory or plan was tapped: open that place or event */
  onOpenTarget: (kind: "event" | "place", id: string) => void;
  /** go to the People tab, on a section, maybe straight into a chat */
  onOpenPeople: (req: { section: PeopleSection; tab?: FriendsTab; chat?: string }) => void;
  onToast: (m: string) => void;
}) {
  const [state, setState] = useState<PeopleState | null>(null);
  const [chats, setChats] = useState<ChatListDto | null>(null);
  const [family, setFamily] = useState<FamilyState | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [immersive, setImmersive] = useState(false);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    const r = await callApi<PeopleState>("/api/people");
    if (alive.current && r.ok) setState(r.data);
  }, []);
  const reloadChats = useCallback(async () => {
    const r = await callApi<ChatListDto>("/api/chat");
    if (alive.current && r.ok) setChats(r.data);
  }, []);
  const reloadFamily = useCallback(async () => {
    const r = await callApi<FamilyState>("/api/family");
    if (alive.current && r.ok) setFamily(r.data);
  }, []);

  useEffect(() => {
    alive.current = true;
    void reload();
    void reloadChats();
    void reloadFamily();
    const visible = () => document.visibilityState === "visible";
    const slow = setInterval(() => visible() && (void reload(), void reloadFamily()), 60_000);
    const fast = setInterval(() => visible() && void reloadChats(), 20_000);
    const onShow = () => visible() && (void reload(), void reloadChats(), void reloadFamily());
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive.current = false;
      clearInterval(slow);
      clearInterval(fast);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [reload, reloadChats, reloadFamily]);

  const act = useCallback(async (body: Record<string, unknown>): Promise<Result> => {
    const r = await callApi<PeopleState & { note: string | null }>("/api/people", body);
    if (!r.ok) return { ok: false, reason: r.message };
    if (alive.current) setState(r.data);
    void reloadChats();
    return { ok: true, note: r.data.note ?? undefined };
  }, [reloadChats]);

  const familyAct = useCallback(async (body: Record<string, unknown>): Promise<Result> => {
    const r = await callApi<FamilyState>("/api/family", body);
    if (!r.ok) return { ok: false, reason: r.message };
    if (alive.current) setFamily(r.data);
    void reload(); // family members count as friends
    void reloadChats();
    return { ok: true };
  }, [reload, reloadChats]);

  const relation = useCallback(
    (id: string): Relation => ({
      self: state?.me.id === id,
      friend: !!state?.friends.some((p) => p.id === id),
      sent: !!state?.outgoing.some((p) => p.id === id),
      received: !!state?.incoming.some((p) => p.id === id),
      following: !!state?.following.some((p) => p.id === id),
    }),
    [state]
  );

  const waiting = state?.incoming.length ?? 0;
  const chatUnread = chats?.unread ?? 0;
  const badge = chatUnread + waiting + (family?.invites.length ?? 0);

  const api = useMemo<PeopleApi>(
    () => ({
      state,
      relation,
      connected: (id) => {
        const r = relation(id);
        return r.friend || r.following;
      },
      follow: (id, on) => act({ action: "follow", id, on }),
      addFriend: (by) => act({ action: "friend", ...by }),
      respond: (id, accept) => act({ action: "respond", id, accept }),
      unfriend: (id) => act({ action: "remove", id }),
      openProfile: (id) => setProfileId(id),
      openFriends: (tab = "friends") => onOpenPeople({ section: "friends", tab }),
      openFamily: () => onOpenPeople({ section: "family" }),
      openChat: (key) => onOpenPeople({ section: "chats", chat: key }),
      reload,
      waiting,
      chats,
      reloadChats,
      chatUnread,
      family,
      familyAct,
      setImmersive,
      immersive,
      badge,
    }),
    [state, relation, act, reload, waiting, chats, reloadChats, chatUnread, family, familyAct, immersive, badge, onOpenPeople]
  );

  return (
    <PeopleContext.Provider value={api}>
      {children}
      {profileId && (
        <ProfileSheet
          id={profileId}
          onClose={() => setProfileId(null)}
          onToast={onToast}
          onOpenTarget={(k, id) => {
            setProfileId(null);
            onOpenTarget(k, id);
          }}
          onMessage={(id) => {
            setProfileId(null);
            onOpenPeople({ section: "chats", chat: `u:${id}` });
          }}
        />
      )}
    </PeopleContext.Provider>
  );
}
