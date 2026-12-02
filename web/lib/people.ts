"use client";

// Follows, friends, chats and the family, for the whole customer app. The provider (components/people/PeopleProvider)
// loads the picture once and keeps it fresh, so any screen can show a follow or friend button, an unread count or the
// family's name for any person without asking the server again.

import { createContext, useContext } from "react";
import type { ChatListDto, FamilyState, PeopleState } from "./appTypes";

export type Result = { ok: true; note?: string } | { ok: false; reason: string };
export type Relation = { self: boolean; friend: boolean; sent: boolean; received: boolean; following: boolean };
export type FriendsTab = "friends" | "requests" | "following" | "followers";
export type PeopleSection = "chats" | "friends" | "family";
/** Asks the People tab to open on a section (and maybe one chat). n changes on every ask. */
export type PeopleRequest = { section: PeopleSection; tab?: FriendsTab; chat?: string; n: number };

export type PeopleApi = {
  state: PeopleState | null;
  relation: (id: string) => Relation;
  /** a friend, family or someone this person follows */
  connected: (id: string) => boolean;
  follow: (id: string, on: boolean) => Promise<Result>;
  /** by id (from a profile) or by friend tag */
  addFriend: (by: { id: string } | { tag: string }) => Promise<Result>;
  respond: (id: string, accept: boolean) => Promise<Result>;
  /** unfriend, or take back a request that was sent */
  unfriend: (id: string) => Promise<Result>;
  openProfile: (id: string) => void;
  /** go to the People tab */
  openFriends: (tab?: FriendsTab) => void;
  openFamily: () => void;
  /** open a chat: "u:<userId>" or "f:<familyId>" */
  openChat: (key: string) => void;
  reload: () => Promise<void>;
  /** number of friend requests waiting for an answer */
  waiting: number;

  chats: ChatListDto | null;
  reloadChats: () => Promise<void>;
  /** unread messages across all chats */
  chatUnread: number;
  family: FamilyState | null;
  familyAct: (body: Record<string, unknown>) => Promise<Result>;
  /** a chat is open full screen: the bottom bar steps out of the way on phones */
  setImmersive: (on: boolean) => void;
  immersive: boolean;
  /** everything that needs the person's attention in the People tab: unread messages, requests, family invites */
  badge: number;
};

export const PeopleContext = createContext<PeopleApi | null>(null);

export function usePeople(): PeopleApi {
  const ctx = useContext(PeopleContext);
  if (!ctx) throw new Error("usePeople must be used inside <PeopleProvider>");
  return ctx;
}
