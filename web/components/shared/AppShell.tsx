"use client";

import { FEATURES, COMING_SOON } from "@/lib/features";
import { useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import AccountScreen from "@/components/account/AccountScreen";
import ThemePicker from "@/components/account/ThemePicker";
import TopUp from "@/components/account/TopUp";
import AdminApp from "@/components/admin/AdminApp";
import AgentApp from "@/components/agent/AgentApp";
import AuthFlow from "@/components/auth/AuthFlow";
import EventsScreen from "@/components/events/EventsScreen";
import HomeScreen, { HomeRequest } from "@/components/home/HomeScreen";
import ExploreScreen, { ExploreView } from "@/components/events/ExploreScreen";
import PeopleScreen from "@/components/people/PeopleScreen";
import PlacesScreen from "@/components/places/PlacesScreen";
import Landing from "@/components/landing/Landing";
import ActiveRental from "@/components/rental/ActiveRental";
import OverdueNotice from "@/components/rental/OverdueNotice";
import ScanScreen, { ScanRequest } from "@/components/scan/ScanScreen";
import BottomBar, { Tab } from "./BottomBar";
import Backdrop from "./Backdrop";
import Warmup from "./Warmup";
import { TabPanels } from "./Motion";
import Mascot from "./Mascot";
import PeopleProvider from "@/components/people/PeopleProvider";
import { AccountProvider, useAccount } from "@/lib/account";
import { AdminProvider } from "@/lib/admin";
import { EventsProvider } from "@/lib/events";
import { PlacesProvider } from "@/lib/places";
import { AgentProvider } from "@/lib/agent";
import "@/styles/motion.css";
import { AuthProvider, useAuth } from "@/lib/auth";
import { LocationProvider } from "@/lib/location";
import { cn } from "@/lib/cn";
import { PeopleRequest, usePeople } from "@/lib/people";
import { useMedia } from "@/lib/useMedia";
import { callApi } from "@/lib/api";
import { RULES } from "@/lib/mock";
import { AppProvider, useApp } from "@/lib/store";

const TAB_ORDER = ["home", "explore", "people", "account"] as const;
// built quietly a moment after start, while idle, so opening them is instant; the map keeps its size while it is out of sight
const WARM = ["explore"] as const;
const KEEP = ["home"] as const;

/** The bottom bar for customers: it knows about unread messages, and steps aside while a chat is open on a phone. */
function CustomerBar({ tab, onTab, onScan }: { tab: Tab; onTab: (t: Tab) => void; onScan: () => void }) {
  const people = usePeople();
  const wide = useMedia("(min-width: 768px)");
  if (people.immersive && !wide) return null;
  return <BottomBar tab={tab} onTab={onTab} onScan={onScan} more peopleBadge={people.badge} />;
}

/** The customer app: Home map, Explore (events and places), Scan, People, Account. */
function CustomerApp() {
  const { rental } = useApp();
  const { session } = useAuth();
  const { updateProfile, ready, themePicked, saveData } = useAccount();
  const [tab, setTab] = useState<Tab>("home");
  // the bar answers a tap at once; the screens follow a moment later so a tap never waits for a screen to draw
  const shownTab = useDeferredValue(tab);
  const [scan, setScan] = useState<ScanRequest | null>(null);
  const [rentalOpen, setRentalOpen] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [resumeRef, setResumeRef] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [exploreView, setExploreView] = useState<ExploreView>("events");
  const [peopleReq, setPeopleReq] = useState<PeopleRequest | null>(null);
  const [eventReq, setEventReq] = useState<{ id: string | null; n: number } | null>(null);
  const [placeReq, setPlaceReq] = useState<{ id: string | null; n: number } | null>(null);
  const [homeReq, setHomeReq] = useState<HomeRequest | null>(null);
  const asks = useRef(0);

  function goTab(t: Tab) {
    setTab(t);
  }
  /** Opens the People tab on a section, maybe straight into one chat. */
  const openPeople = useCallback((req: { section: PeopleRequest["section"]; tab?: PeopleRequest["tab"]; chat?: string }) => {
    setPeopleReq({ ...req, n: ++asks.current });
    setTab("people");
  }, []);
  /** Opens one event's or place's own page, or (with null) the tab's list. */
  function openPage(kind: "event" | "place", id: string | null) {
    const ask = { id, n: ++asks.current };
    if (kind === "event") setEventReq(ask);
    else setPlaceReq(ask);
    setExploreView(kind === "event" ? "events" : "places");
    goTab("explore");
  }
  /** Back on the map, with something selected or directions started. */
  function showOnMap(kind: HomeRequest["kind"], id: string, action: HomeRequest["action"] = "select") {
    setHomeReq({ kind, id, action, n: ++asks.current });
    setTab("home");
  }

  // whoever is signed in decides the name, contact details and Google photo shown on the Account screen
  useEffect(() => {
    if (session) updateProfile({ name: session.name, email: session.email ?? "", phone: session.phone ?? "", photo: session.picture ?? "" });
  }, [session, updateProfile]);

  // coming back from Paynow's card page: reopen the top-up screen on that payment
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("paynow");
    if (FEATURES.payments && ref && /^VRC-[A-Z0-9]{12}$/.test(ref)) {
      setResumeRef(ref);
      setTopUpOpen(true);
    }
    if (ref !== null) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  function openScan(req: ScanRequest = {}) {
    if (!FEATURES.powerBanks) {
      setToast(COMING_SOON.powerBanks);
      return;
    }
    // one power bank at a time: renting again just opens the current rental
    if (rental && req.mode !== "buy") {
      if (req.mode === "rent") setToast("You already have a power bank out.");
      setRentalOpen(true);
      return;
    }
    setScan(req);
  }

  return (
    <PeopleProvider onOpenTarget={(k, id) => openPage(k, id)} onOpenPeople={openPeople} onToast={setToast}>
      <Backdrop tab={tab} />
      <Warmup />
      {/* every screen stays mounted once opened, so the map and each tab keep their place; they slide past each other */}
      <TabPanels
        order={TAB_ORDER}
        tab={shownTab}
        warm={saveData ? undefined : WARM}
        keepSize={KEEP}
        panels={{
          home: (
            <HomeScreen
              onScan={() => openScan()}
              onRent={(s) => openScan({ station: s, mode: "rent" })}
              onBuy={(s) => openScan({ station: s, mode: "buy" })}
              onOpenRental={() => setRentalOpen(true)}
              onTopUp={() => setTopUpOpen(true)}
              request={homeReq}
              onOpenEvent={(id) => openPage("event", id)}
              onOpenPlace={(id) => openPage("place", id)}
              onOpenEvents={() => openPage("event", null)}
              onOpenPlaces={() => openPage("place", null)}
            />
          ),
          explore: (
            <ExploreScreen
              view={exploreView}
              onView={setExploreView}
              events={
                <EventsScreen
                  request={eventReq}
                  onDirections={(id) => showOnMap("event", id, "directions")}
                  onShowMap={(id) => showOnMap("event", id)}
                  onPickStation={(id) => showOnMap("station", id)}
                  onToast={setToast}
                />
              }
              places={
                <PlacesScreen
                  request={placeReq}
                  onDirections={(id) => showOnMap("place", id, "directions")}
                  onShowMap={(id) => showOnMap("place", id)}
                  onPickStation={(id) => showOnMap("station", id)}
                  onToast={setToast}
                />
              }
            />
          ),
          people: <PeopleScreen request={peopleReq} active={tab === "people"} onToast={setToast} onOpenTarget={(k, id) => openPage(k, id)} onStation={(id) => showOnMap("station", id)} />,
          account: <AccountScreen onTopUp={() => setTopUpOpen(true)} onToast={setToast} />,
        }}
      />

      <CustomerBar tab={tab} onTab={goTab} onScan={() => openScan()} />

      {scan && (
        <ScanScreen
          initialStation={scan.station}
          initialMode={scan.mode}
          onClose={() => setScan(null)}
          onTopUp={() => {
            setScan(null);
            setTopUpOpen(true);
          }}
          onOpenRental={() => {
            setScan(null);
            setRentalOpen(true);
          }}
        />
      )}

      {topUpOpen && (
        <TopUp
          resumeRef={resumeRef}
          onClose={() => {
            setTopUpOpen(false);
            setResumeRef(null);
          }}
        />
      )}
      {rentalOpen && <ActiveRental onClose={() => setRentalOpen(false)} />}

      <OverdueNotice />
      {ready && !themePicked && <ThemePicker />}

      {toast && (
        <div
          role="status"
          className="anim-sheet fixed left-1/2 top-24 z-[90] max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-full bg-fg px-5 py-3 text-sm font-semibold text-bg shadow-card"
        >
          {toast}
        </div>
      )}
    </PeopleProvider>
  );
}

/** Decides what to show: landing, sign in, or the app for the signed-in role. */
function Gate() {
  const { status, session } = useAuth();
  const [screen, setScreen] = useState<"login" | "signup" | "apply" | "google-verify" | null>(null);
  const [googleNote, setGoogleNote] = useState<string | null>(null);

  // back from Google: success lands in the app (the session cookie is already set); a problem opens the login screen with a note
  useEffect(() => {
    const g = new URLSearchParams(window.location.search).get("google");
    if (g === null) return;
    window.history.replaceState(null, "", window.location.pathname);
    const notes: Record<string, string> = {
      off: "Google sign-in isn't set up yet. Use your email and password for now.",
      cancelled: "Google sign-in was cancelled.",
      blocked: "That Google account can't be used to sign in here. Log in with your email and password instead.",
      busy: "Too many attempts. Try again in a few minutes.",
      mail: "We couldn't email you a sign-in code just now. Please try again in a minute.",
      failed: "Google sign-in didn't work. Please try again.",
    };
    if (g === "verify") {
      setScreen("google-verify"); // Google said yes; the emailed code is the last step
    } else if (g !== "ok") {
      setGoogleNote(notes[g] ?? notes.failed);
      setScreen("login");
    }
  }, []);

  if (status === "loading") {
    return (
      <div className="absolute inset-0 grid place-items-center">
        <Mascot size={72} />
      </div>
    );
  }

  if (!session) {
    if (screen)
      return <AuthFlow key={screen} start={screen} notice={googleNote} onExit={() => setScreen(null)} onAuthed={() => setScreen(null)} />;
    return <Landing onLogin={() => setScreen("login")} onSignup={() => setScreen("signup")} onApply={() => setScreen("apply")} />;
  }

  if (session.role === "agent")
    return (
      <AgentProvider>
        <AgentApp />
      </AgentProvider>
    );
  if (session.role === "admin")
    return (
      <AdminProvider>
        <AdminApp />
      </AdminProvider>
    );

  return (
    <LocationProvider>
      <AppProvider>
        <EventsProvider>
          <PlacesProvider>
            <CustomerApp />
          </PlacesProvider>
        </EventsProvider>
      </AppProvider>
    </LocationProvider>
  );
}

/**
 * Keeps the prices on screen in step with the ones the server really charges (the admin can change them).
 * Runs once at start, whenever the app comes back to the front, and every few minutes.
 */
function useServerRules(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    async function load() {
      const r = await callApi<{ rules: typeof RULES }>("/api/rules");
      if (!alive || !r.ok) return;
      const next = r.data.rules;
      if ((Object.keys(next) as (keyof typeof RULES)[]).some((k) => typeof next[k] === "number" && RULES[k] !== next[k])) {
        Object.assign(RULES, next);
        setVersion((v) => v + 1); // re-draw everything with the new numbers
      }
    }
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const t = setInterval(onVisible, 5 * 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return version;
}

export default function AppShell() {
  useServerRules();
  return (
    <AccountProvider>
      <AuthProvider>
        <main className="relative h-dvh w-full overflow-hidden bg-bg">
          <Gate />
        </main>
      </AuthProvider>
    </AccountProvider>
  );
}
