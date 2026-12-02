"use client";

import { useState } from "react";
import { Banknote, ChevronRight, CircleHelp, Clock, CreditCard, LogOut, QrCode, Settings, User, Users, Wallet } from "lucide-react";
import Avatar from "@/components/shared/Avatar";
import { PaneContext } from "@/components/shared/SubPage";
import { profilePhoto, useAccount } from "@/lib/account";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { RULES, money } from "@/lib/mock";
import { useApp } from "@/lib/store";
import { usePeople } from "@/lib/people";
import { useMedia } from "@/lib/useMedia";
import HelpPage from "./HelpPage";
import HistoryPage from "./HistoryPage";
import MethodsPage from "./MethodsPage";
import ProfilePage from "./ProfilePage";
import QrSheet from "./QrSheet";
import SettingsPage from "./SettingsPage";

type PageId = "overview" | "profile" | "methods" | "history" | "settings" | "help";
type Icon = React.ComponentType<{ size?: number; className?: string }>;
type Item = { id: PageId | "qr" | "friends"; icon: Icon; label: string; hint?: string; only?: "wide" | "narrow" };
type Group = { title: string; items: Item[] };

/** A row in the phone menu: opens the page over the whole screen. */
function MenuRow({ item, onClick }: { item: Item; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button onClick={onClick} className="flex w-full items-center gap-4 border-b border-line px-4 py-4 text-left last:border-b-0">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-raised">
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block font-bold">{item.label}</span>
        {item.hint && <span className="block truncate text-sm text-muted">{item.hint}</span>}
      </span>
      <ChevronRight size={20} className="text-muted" />
    </button>
  );
}

/** An item in the side menu of a wide window: the open page is tinted. */
function NavItem({ item, active, onClick }: { item: Item; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] font-semibold transition-colors",
        active ? "bg-lime/15 font-bold text-lime" : "text-fg hover:bg-raised"
      )}
    >
      <Icon size={18} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
    </button>
  );
}

/** Credits balance, progress to the rental minimum, and the top-up buttons. */
function Credits({ onTopUp, onQr }: { onTopUp: () => void; onQr: () => void }) {
  const { balance } = useApp();
  const pct = Math.min(100, Math.round((balance / RULES.minBalance) * 100));
  const enough = balance >= RULES.minBalance;
  return (
    <>
      <div className="rounded-3xl bg-lime p-5 text-ink shadow-card">
        <p className="text-xs font-bold uppercase tracking-wider opacity-80">VRC Credits</p>
        <p className="font-heading text-5xl font-bold leading-tight">{money(balance)}</p>
        <div
          className="mt-3 h-3 overflow-hidden rounded-full bg-ink/20"
          role="progressbar"
          aria-valuenow={Math.min(balance, RULES.minBalance)}
          aria-valuemin={0}
          aria-valuemax={RULES.minBalance}
          aria-label="Progress toward the minimum rental balance"
        >
          <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-sm font-semibold">
          {enough
            ? `You're above the ${RULES.minBalance}-credit minimum. Ready to rent.`
            : `${money(RULES.minBalance - balance)} more to reach the ${RULES.minBalance}-credit minimum.`}
        </p>
        <div className="mt-4 flex gap-2">
          <button onClick={onTopUp} className="flex-1 rounded-full bg-ink py-3.5 text-base font-bold text-lime">
            Top up
          </button>
          <button onClick={onQr} className="flex items-center justify-center gap-2 rounded-full border-2 border-ink px-4 py-3.5 text-sm font-bold">
            <Banknote size={18} /> Pay cash
          </button>
        </div>
      </div>

      <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
        <span className="font-bold text-fg">How credits work: </span>
        they&apos;re non-transferable and can only be used on VRC rentals and purchases. Unused cash top-ups can be refunded to where they came from.
        Promo credits can&apos;t.
      </p>
    </>
  );
}

export default function AccountScreen({ onTopUp, onToast }: { onTopUp: () => void; onToast: (m: string) => void }) {
  const { history } = useApp();
  const { profile, methods } = useAccount();
  const { signOut } = useAuth();
  const people = usePeople();
  const wide = useMedia("(min-width: 768px)");
  const [page, setPage] = useState<PageId | null>(null);
  const [qr, setQr] = useState(false);

  const current: PageId | null = wide ? (page ?? "overview") : page && page !== "overview" ? page : null;
  const back = () => setPage(null);

  const groups: Group[] = [
    {
      title: "Wallet",
      items: [
        { id: "overview", icon: Wallet, label: "Overview", only: "wide" },
        { id: "methods", icon: CreditCard, label: "Payment methods", hint: methods.length ? `${methods.length} saved` : "None saved yet" },
        { id: "history", icon: Clock, label: "History", hint: `${history.length} transactions` },
        { id: "qr", icon: QrCode, label: "My QR code", hint: "For cash top-ups with an agent" },
      ],
    },
    {
      title: "Account",
      items: [
        { id: "profile", icon: User, label: "Profile", only: "wide" },
        {
          id: "friends",
          icon: Users,
          label: "Friends",
          hint: people.waiting ? `${people.waiting} request${people.waiting === 1 ? "" : "s"} waiting` : people.state ? `${people.state.friends.length} friends · ${people.state.following.length} following` : "Your tag, friends and followers",
        },
        { id: "settings", icon: Settings, label: "Settings", hint: "Appearance, contact, notifications, password" },
      ],
    },
    { title: "Support", items: [{ id: "help", icon: CircleHelp, label: "Help and support" }] },
  ];
  const pick = (id: Item["id"]) => (id === "qr" ? setQr(true) : id === "friends" ? people.openFriends(people.waiting ? "requests" : "friends") : setPage(id));

  const detail = (
    <>
      {current === "overview" && (
        <div className="space-y-4">
          <h2 className="font-heading text-3xl font-bold">Overview</h2>
          <Credits onTopUp={onTopUp} onQr={() => setQr(true)} />
        </div>
      )}
      {current === "profile" && <ProfilePage onBack={back} onToast={onToast} />}
      {current === "methods" && <MethodsPage onBack={back} onToast={onToast} onShowQr={() => setQr(true)} />}
      {current === "history" && <HistoryPage onBack={back} />}
      {current === "settings" && <SettingsPage onBack={back} onToast={onToast} />}
      {current === "help" && <HelpPage onBack={back} />}
    </>
  );

  const logout = (
    <button onClick={signOut} className="flex w-full items-center justify-center gap-2 rounded-full border border-line bg-surface py-4 font-bold">
      <LogOut size={18} /> Log out
    </button>
  );

  return (
    <div className="absolute inset-0 overflow-y-auto px-4 pb-36 pt-[max(1.5rem,env(safe-area-inset-top))]">
      {wide ? (
        <div className="mx-auto grid max-w-5xl grid-cols-[17rem_minmax(0,1fr)] items-start gap-8">
          <aside className="sticky top-0 space-y-4">
            <h1 className="font-heading text-3xl font-bold">Account</h1>
            <button
              onClick={() => setPage("profile")}
              aria-label="Edit profile"
              className="flex w-full items-center gap-3 rounded-3xl border border-line bg-surface p-3 text-left shadow-card"
            >
              <Avatar id={profile.avatar} size={48} src={profilePhoto(profile)} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-heading text-base font-bold">{profile.name}</span>
                <span className="block truncate text-xs text-muted">{profile.email || profile.phone}</span>
              </span>
            </button>
            <nav aria-label="Account" className="stagger space-y-4 rounded-3xl border border-line bg-surface p-3">
              {groups.map((g) => (
                <div key={g.title}>
                  <p className="px-3 pb-1 text-xs font-bold uppercase tracking-wider text-muted">{g.title}</p>
                  <div className="space-y-0.5">
                    {g.items
                      .filter((i) => i.only !== "narrow")
                      .map((i) => (
                        <NavItem key={i.id} item={i} active={i.id === current} onClick={() => pick(i.id)} />
                      ))}
                  </div>
                </div>
              ))}
            </nav>
            {logout}
          </aside>
          <PaneContext.Provider value={true}>
            <section key={current} aria-label="Details" className="page-in min-w-0 max-w-2xl">
              {detail}
            </section>
          </PaneContext.Provider>
        </div>
      ) : (
        <div className="stagger mx-auto max-w-xl space-y-4">
          <h1 className="font-heading text-3xl font-bold">Account</h1>

          <div className="flex items-center gap-4 rounded-3xl border border-line bg-surface p-4 shadow-card">
            <Avatar id={profile.avatar} size={64} src={profilePhoto(profile)} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-heading text-xl font-bold">{profile.name}</p>
              <p className="truncate text-sm text-muted">{profile.email || profile.phone}</p>
            </div>
            <button onClick={() => setPage("profile")} className="rounded-full border border-line px-4 py-2 text-sm font-bold">
              Edit
            </button>
          </div>

          <Credits onTopUp={onTopUp} onQr={() => setQr(true)} />

          {groups.map((g) => (
            <div key={g.title}>
              <p className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-muted">{g.title}</p>
              <div className="overflow-hidden rounded-3xl border border-line bg-surface">
                {g.items
                  .filter((i) => i.only !== "wide")
                  .map((i) => (
                    <MenuRow key={i.id} item={i} onClick={() => pick(i.id)} />
                  ))}
              </div>
            </div>
          ))}

          {logout}
          {detail}
        </div>
      )}
      {qr && <QrSheet onClose={() => setQr(false)} />}
    </div>
  );
}
