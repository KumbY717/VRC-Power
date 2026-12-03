"use client";

import { FEATURES } from "@/lib/features";
import { Compass, Home, QrCode, Users } from "lucide-react";
import Avatar from "@/components/shared/Avatar";
import { useGlide } from "./Motion";
import { profilePhoto, useAccount } from "@/lib/account";
import { cn } from "@/lib/cn";

export type Tab = "home" | "explore" | "people" | "account";

function TabButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-semibold transition-colors",
        active ? "text-lime" : "text-muted hover:text-fg"
      )}
    >
      {children}
      {label}
    </button>
  );
}

/**
 * A raised Scan button in the middle with tabs either side. Customers get Home, Explore (events and places), Scan, People, Account (`more`);
 * Agents keep two tabs, and their left tab can be renamed ("Shift").
 */
export default function BottomBar({
  tab,
  onTab,
  onScan,
  homeLabel = "Home",
  HomeIcon = Home,
  more = false,
  peopleBadge = 0,
}: {
  tab: Tab;
  onTab: (t: Tab) => void;
  onScan: () => void;
  homeLabel?: string;
  HomeIcon?: React.ComponentType<{ size?: number }>;
  /** also show the Explore and People tabs */
  more?: boolean;
  /** unread messages, friend requests and family invites */
  peopleBadge?: number;
}) {
  const { profile } = useAccount();
  const { wrap, style, armed } = useGlide<HTMLDivElement>('[aria-current="page"]', tab);
  return (
    <nav
      className={cn("fixed left-1/2 z-50 -translate-x-1/2", more ? "w-[min(26rem,calc(100%-1rem))]" : "w-[min(22rem,calc(100%-2rem))]")}
      style={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      aria-label="Main"
    >
      <div ref={wrap} className={cn("relative flex h-16 items-center rounded-full border border-line bg-surface map-glass shadow-card", more ? "gap-0.5 px-2" : "justify-between px-4")}>
        <span aria-hidden="true" className={cn("pointer-events-none absolute left-0 top-0 rounded-2xl bg-lime/15", armed && "slide-glide")} style={style} />
        <TabButton active={tab === "home"} label={homeLabel} onClick={() => onTab("home")}>
          <HomeIcon size={22} />
        </TabButton>
        {more && (
          <TabButton active={tab === "explore"} label="Explore" onClick={() => onTab("explore")}>
            <Compass size={22} />
          </TabButton>
        )}
        {more && FEATURES.powerBanks && <span className="w-[4.5rem] shrink-0" aria-hidden="true" />}
        {FEATURES.powerBanks && <button
          onClick={onScan}
          aria-label="Scan QR code"
          className="absolute left-1/2 -top-6 grid h-[4.25rem] w-[4.25rem] -translate-x-1/2 place-items-center rounded-full border-4 border-bg bg-lime text-ink shadow-card transition-transform hover:scale-105"
        >
          <QrCode size={28} strokeWidth={2.2} />
        </button>}
        {more && (
          <TabButton active={tab === "people"} label="People" onClick={() => onTab("people")}>
            <span className="relative">
              <Users size={22} />
              {peopleBadge > 0 && (
                <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full border-2 border-surface bg-bad px-0.5 text-[10px] font-bold leading-none text-ink" aria-label={`${peopleBadge} new`}>
                  {peopleBadge > 9 ? "9+" : peopleBadge}
                </span>
              )}
            </span>
          </TabButton>
        )}
        <TabButton active={tab === "account"} label="Account" onClick={() => onTab("account")}>
          {/* the person's own picture (uploaded, Google or cartoon); a lime ring shows when this tab is open */}
          <span className={cn("grid place-items-center rounded-full p-[2px]", tab === "account" ? "ring-2 ring-lime" : "ring-1 ring-line")}>
            <Avatar id={profile.avatar} size={22} src={profilePhoto(profile)} />
          </span>
        </TabButton>
      </div>
    </nav>
  );
}
