"use client";

import { FEATURES } from "@/lib/features";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarDays, List, MapPin, MapPinned, QrCode, Search, SlidersHorizontal } from "lucide-react";
import EventSheet from "@/components/events/EventSheet";
import EventsList from "@/components/events/EventsList";
import EventsPanel from "@/components/events/EventsPanel";
import NotificationsBell from "@/components/events/NotificationsBell";
import PlaceSheet from "@/components/places/PlaceSheet";
import PlacesPanel, { PlacesList } from "@/components/places/PlacesPanel";
import BalanceChip from "@/components/shared/BalanceChip";
import Logo from "@/components/shared/Logo";
import Mascot from "@/components/shared/Mascot";
import Sheet from "@/components/shared/Sheet";
import RentalBanner from "@/components/rental/RentalBanner";
import RentalTimerChip from "@/components/rental/RentalTimerChip";
import LocationIntro from "./LocationIntro";
import MapView from "./MapView";
import NavPanel from "./NavPanel";
import NearbyList from "./NearbyList";
import StationSheet from "./StationSheet";
import { cn } from "@/lib/cn";
import type { EventDto, PlaceDto } from "@/lib/appTypes";
import { eventAsStation, useEvents } from "@/lib/events";
import { useLocation } from "@/lib/location";
import { placeAsStation, usePlaces } from "@/lib/places";
import { useMedia } from "@/lib/useMedia";
import { RULES, Station, avgCharge, isAvailable, readyCount } from "@/lib/mock";
import { useApp } from "@/lib/store";

/** Something another part of the app asks the map screen to do (n changes on every ask, so the same ask can repeat). */
export type HomeRequest = { kind: "station" | "event" | "place"; id: string; action: "select" | "directions"; n: number };

function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface map-glass px-4 py-2.5 shadow-card">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="font-heading text-xl font-bold leading-tight">
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-muted">{unit}</span>}
      </p>
    </div>
  );
}

export default function HomeScreen({
  onScan,
  onRent,
  onBuy,
  onOpenRental,
  onTopUp,
  request,
  onOpenEvent,
  onOpenPlace,
  onOpenEvents,
  onOpenPlaces,
}: {
  onScan: () => void;
  onRent: (s: Station) => void;
  onBuy: (s: Station) => void;
  onOpenRental: () => void;
  onTopUp: () => void;
  request: HomeRequest | null;
  /** open one event's or place's own page in its tab */
  onOpenEvent: (id: string) => void;
  onOpenPlace: (id: string) => void;
  /** open the Events or Places tab */
  onOpenEvents: () => void;
  onOpenPlaces: () => void;
}) {
  const { stations, balance, rental } = useApp();
  const PB = FEATURES.powerBanks;
  const { pos } = useLocation();
  const { events, byId: eventById, now: eventsNow, posters, setPosters } = useEvents();
  const { places, byId: placeById, pins, setPins } = usePlaces();
  const lg = useMedia("(min-width: 1024px)");
  const md = useMedia("(min-width: 768px)");
  const [query, setQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false); // phones: the three numbers start folded away
  const [navId, setNavId] = useState<string | null>(null); // the station we are giving directions to
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [navEventId, setNavEventId] = useState<string | null>(null); // or the event we are giving directions to
  const [eventsOpen, setEventsOpen] = useState(false); // phones: the events list
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [navPlaceId, setNavPlaceId] = useState<string | null>(null); // or the place we are giving directions to
  const [placesOpen, setPlacesOpen] = useState(false); // phones: the places list
  const tallEnough = useMedia("(min-height: 720px)");
  const [routeLine, setRouteLine] = useState<{ coords: [number, number][]; fit: number } | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stations.filter(
      (s) =>
        (!q || s.name.toLowerCase().includes(q) || s.venue.toLowerCase().includes(q) || s.address.toLowerCase().includes(q)) &&
        (!onlyAvailable || isAvailable(s))
    );
  }, [stations, query, onlyAvailable]);

  // with no stations yet, the search box finds events and places instead
  const q2 = query.trim().toLowerCase();
  const shownEvents = useMemo(() => (PB || !q2 ? events : events.filter((e) => `${e.title} ${e.venue} ${e.address} ${e.category}`.toLowerCase().includes(q2))), [PB, q2, events]);
  const shownPlaces = useMemo(() => (PB || !q2 ? places : places.filter((p) => `${p.name} ${p.address} ${p.category}`.toLowerCase().includes(q2))), [PB, q2, places]);

  const selected = stations.find((s) => s.id === selectedId) ?? null;
  const selectedEvent = selectedEventId ? eventById(selectedEventId) ?? null : null;
  const navEvent = navEventId ? eventById(navEventId) ?? null : null;
  const selectedPlace = selectedPlaceId ? placeById(selectedPlaceId) ?? null : null;
  const navPlace = navPlaceId ? placeById(navPlaceId) ?? null : null;
  // fixed when the directions start, so a moving GPS dot doesn't keep replacing it
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const eventStation = useMemo(() => (navEvent ? eventAsStation(navEvent, pos) : null), [navEvent]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const placeStation = useMemo(() => (navPlace ? placeAsStation(navPlace, pos) : null), [navPlace]);
  const navStation = stations.find((s) => s.id === navId) ?? eventStation ?? placeStation;
  const placesWithStation = useMemo(() => new Set(places.filter((p) => p.stationIds.some((id) => stations.some((s) => s.id === id))).map((p) => p.id)), [places, stations]);
  const live = stations.filter((s) => s.status === "online");
  // nothing is open on the left, so the Places card and the numbers can show
  const leftFree = !selected && !selectedEvent && !selectedPlace && !navStation && !listOpen && !eventsOpen && !placesOpen;
  const banksReady = stations.reduce((n, s) => n + readyCount(s), 0);
  const banksTotal = stations.reduce((n, s) => n + s.slots.length, 0);
  const charged = live.filter((s) => readyCount(s) > 0);
  const avg = charged.length
    ? Math.round(charged.reduce((n, s) => n + avgCharge(s), 0) / charged.length)
    : 0;

  function pick(id: string | null) {
    if (navId && id && id !== navId) setNavId(null); // choosing another station ends the directions
    if (id) {
      setSelectedEventId(null);
      setNavEventId(null);
      setSelectedPlaceId(null);
      setNavPlaceId(null);
    }
    setSelectedId(id);
    setListOpen(false);
  }

  function startDirections(s: Station) {
    setSelectedEventId(null);
    setNavEventId(null);
    setSelectedPlaceId(null);
    setNavPlaceId(null);
    setSelectedId(s.id);
    setNavId(s.id);
  }

  /** Opens an event: the map moves to it and its card opens. Any station card or directions give way. */
  function pickEvent(id: string | null) {
    if (id) {
      setSelectedId(null);
      setNavId(null);
      setNavEventId(null);
      setSelectedPlaceId(null);
      setNavPlaceId(null);
      setListOpen(false);
      setEventsOpen(false);
      setPlacesOpen(false);
    }
    setSelectedEventId(id);
  }

  function startEventDirections(e: EventDto) {
    setSelectedId(null);
    setNavId(null);
    setSelectedPlaceId(null);
    setNavPlaceId(null);
    setSelectedEventId(e.id);
    setNavEventId(e.id);
  }

  /** Opens a place: the map moves to it and its card opens. Any station or event card or directions give way. */
  function pickPlace(id: string | null) {
    if (id) {
      setSelectedId(null);
      setNavId(null);
      setSelectedEventId(null);
      setNavEventId(null);
      setNavPlaceId(null);
      setListOpen(false);
      setEventsOpen(false);
      setPlacesOpen(false);
    }
    setSelectedPlaceId(id);
  }

  function startPlaceDirections(p: PlaceDto) {
    setSelectedId(null);
    setNavId(null);
    setSelectedEventId(null);
    setNavEventId(null);
    setSelectedPlaceId(p.id);
    setNavPlaceId(p.id);
  }

  function closeNav() {
    setNavId(null);
    setNavEventId(null);
    setNavPlaceId(null);
  }

  // another tab asked for something on the map ("show on map", "directions", a station link)
  useEffect(() => {
    if (!request) return;
    if (request.kind === "station") {
      const s = stations.find((x) => x.id === request.id);
      if (!s) return;
      if (request.action === "directions") startDirections(s);
      else pick(s.id);
    } else if (request.kind === "event") {
      const e = eventById(request.id);
      if (!e) return;
      if (request.action === "directions") startEventDirections(e);
      else pickEvent(e.id);
    } else {
      const p = placeById(request.id);
      if (!p) return;
      if (request.action === "directions") startPlaceDirections(p);
      else pickPlace(p.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.n]);

  const onRoute = useCallback((coords: [number, number][] | null, refit: boolean) => {
    setRouteLine((prev) => (coords ? { coords, fit: refit ? (prev?.fit ?? 0) + 1 : (prev?.fit ?? 0) } : null));
  }, []);

  return (
    <div className="absolute inset-0">
      <MapView
        stations={visible}
        selectedId={selectedId}
        onSelect={pick}
        insetTop={136}
        insetBottom={navStation ? 400 : selected || selectedEvent || selectedPlace ? 480 : 270}
        insetRight={lg ? 370 : md ? 340 : 0}
        route={routeLine}
        events={shownEvents}
        eventsNow={eventsNow}
        showCards={posters}
        onToggleCards={setPosters}
        selectedEventId={selectedEventId}
        onSelectEvent={pickEvent}
        places={shownPlaces}
        showPlaces={pins}
        onTogglePlaces={setPins}
        selectedPlaceId={selectedPlaceId}
        onSelectPlace={pickPlace}
      />

      {/* soft fade so the top bar stays readable over the map */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-36 bg-gradient-to-b from-bg via-bg/60 to-transparent" />

      {/* the top bar, bottom cards and side list hug the edges of the window and share one side margin */}
      <div
        className="pointer-events-none absolute inset-0 z-20 flex flex-col px-4 md:px-[var(--edge)]"
        style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
      >
        <header className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-3 md:grid md:grid-cols-[1fr_minmax(16rem,36rem)_1fr] md:gap-x-4">
          <div className="md:justify-self-start"><Logo /></div>
          <div className="order-2 ml-auto flex items-center gap-2 md:order-3 md:ml-0 md:justify-self-end">
            {/* the running time stays on screen while a power bank is out, even with a station card open */}
            {rental && <RentalTimerChip onOpen={onOpenRental} />}
            <NotificationsBell onOpen={(k, id) => (k === "event" ? onOpenEvent(id) : onOpenPlace(id))} />
            {FEATURES.payments && <BalanceChip balance={balance} onTopUp={onTopUp} />}
          </div>
          <div className="order-3 flex w-full items-center gap-2 md:order-2 md:w-full">
            <label className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-line bg-surface map-glass px-4 py-3 shadow-card focus-within:border-lime">
              <Search size={18} className="shrink-0 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={PB ? "Search stations or venues" : "Search events and places"}
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
              />
            </label>
            {PB && <button
              onClick={() => setOnlyAvailable((v) => !v)}
              aria-pressed={onlyAvailable}
              aria-label={onlyAvailable ? "Showing stations with power banks ready" : "Show only stations with power banks ready"}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border px-4 py-3 text-sm font-semibold shadow-card",
                onlyAvailable ? "border-lime bg-lime text-ink" : "border-line bg-surface map-glass text-fg hover:border-lime"
              )}
            >
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">{onlyAvailable ? "Available" : "All"}</span>
            </button>}
            {PB && <button
              onClick={() => setListOpen(true)}
              aria-label={`Station list, ${live.length} live`}
              className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface map-glass px-4 py-3 text-sm font-semibold shadow-card hover:border-lime md:hidden"
            >
              <List size={16} /> {live.length}
            </button>}
          </div>
        </header>

        <div className="flex min-h-0 flex-1 items-stretch justify-between gap-4 pb-28 pt-4">
          {/* bottom-left: numbers and the scan prompt (or the running rental) */}
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            {/* top left, just under the logo: the places to visit (wide screens) */}
            <div>
              {leftFree && tallEnough && (
                <div className="anim-sheet pointer-events-auto hidden md:block md:max-w-md">
                  <PlacesPanel selectedId={selectedPlaceId} onOpen={pickPlace} onSeeAll={onOpenPlaces} stationPlaceIds={placesWithStation} />
                </div>
              )}
            </div>
            {leftFree && (
              <div className="anim-sheet space-y-3 md:max-w-md">
                {(shownEvents.length > 0 || shownPlaces.length > 0) && (
                  <div className="pointer-events-auto flex flex-wrap gap-2 md:hidden">
                    {events.length > 0 && (
                      <button
                        onClick={() => setEventsOpen(true)}
                        aria-label={`Upcoming events, ${events.length}`}
                        className="flex w-fit items-center gap-2 rounded-full border border-line bg-surface map-glass px-3.5 py-2 text-xs font-semibold shadow-card"
                      >
                        <CalendarDays size={14} className="text-lime" />
                        {events.length} event{events.length === 1 ? "" : "s"}
                      </button>
                    )}
                    {places.length > 0 && (
                      <button
                        onClick={() => setPlacesOpen(true)}
                        aria-label={`Places to visit, ${places.length}`}
                        className="flex w-fit items-center gap-2 rounded-full border border-line bg-surface map-glass px-3.5 py-2 text-xs font-semibold shadow-card"
                      >
                        <MapPinned size={14} className="text-lime" />
                        {places.length} place{places.length === 1 ? "" : "s"}
                      </button>
                    )}
                  </div>
                )}
                {!PB ? (
                  <div className="pointer-events-auto flex items-center gap-3 rounded-3xl border border-line bg-surface map-glass p-3 shadow-card">
                    <Mascot size={44} />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="font-heading text-lg font-bold">Find your next outing</p>
                      <p className="text-xs text-muted">Events and places across Zimbabwe. <span className="font-semibold text-fg">Power bank stations are coming soon.</span></p>
                    </div>
                  </div>
                ) : rental ? (
                  <div className="pointer-events-auto">
                    <RentalBanner onOpen={onOpenRental} />
                  </div>
                ) : (
                  <>
                    {/* phones: one small button that unfolds the numbers; wider screens always show them */}
                    <button
                      onClick={() => setStatsOpen((v) => !v)}
                      aria-expanded={statsOpen}
                      className="pointer-events-auto flex items-center gap-2 rounded-full border border-line bg-surface map-glass px-3.5 py-2 text-xs font-semibold shadow-card md:hidden"
                    >
                      <BarChart3 size={14} className="text-lime" />
                      {live.length} live · {banksReady} ready
                    </button>
                    <div className={cn("pointer-events-auto grid-cols-3 gap-2 md:grid", statsOpen ? "grid" : "hidden")}>
                      <Stat label="Stations" value={live.length} unit="live" />
                      <Stat label="Banks ready" value={banksReady} unit={`/ ${banksTotal}`} />
                      <Stat label="Avg. charge" value={avg} unit="%" />
                    </div>
                    <div className="pointer-events-auto flex items-center gap-3 rounded-3xl border border-line bg-surface map-glass p-3 shadow-card">
                      <Mascot size={44} />
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="font-heading text-lg font-bold">Ready when you are</p>
                        <p className="text-xs text-muted">
                          Rent from <span className="font-semibold text-fg">${RULES.ratePerHour}/hr</span> · paid from your wallet
                        </p>
                      </div>
                      <button onClick={onScan} className="flex shrink-0 items-center gap-2 rounded-full bg-lime px-4 py-3 text-sm font-bold text-ink hover:brightness-105">
                        <QrCode size={18} /> Scan
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* right: the station list (wide screens; phones open it from the List button) */}
          <div className="pointer-events-auto hidden max-h-[calc(100dvh-26rem)] w-72 shrink-0 flex-col gap-3 self-start md:flex lg:w-80">
          <EventsPanel selectedId={selectedEventId} onOpen={pickEvent} onSeeAll={onOpenEvents} />
          {PB && <aside className="min-h-[7rem] flex-1 overflow-y-auto rounded-3xl border border-line bg-surface map-glass p-4 shadow-card">
            <h2 className="mb-3 flex items-center justify-between font-heading text-lg font-bold">
              <span>
                Nearby stations
                <span className="block text-xs font-medium text-muted">{pos ? "Nearest first" : `${live.length} live now`}</span>
              </span>
              <MapPin size={18} className="text-lime" />
            </h2>
            <NearbyList stations={visible} selectedId={selectedId} onSelect={pick} />
          </aside>}
          </div>
        </div>
      </div>

      {selected && !navStation && (
        <StationSheet station={selected} balance={balance} onClose={() => setSelectedId(null)} onRent={onRent} onBuy={onBuy} onDirections={startDirections} />
      )}

      {selectedEvent && !navStation && (
        <EventSheet
          event={selectedEvent}
          stations={stations}
          now={eventsNow}
          onClose={() => setSelectedEventId(null)}
          onDirections={startEventDirections}
          onPickStation={pick}
          onOpenPage={() => onOpenEvent(selectedEvent.id)}
        />
      )}

      {selectedPlace && !navStation && (
        <PlaceSheet
          place={selectedPlace}
          stations={stations}
          onClose={() => setSelectedPlaceId(null)}
          onDirections={startPlaceDirections}
          onOpenPage={() => onOpenPlace(selectedPlace.id)}
          onPickStation={pick}
        />
      )}

      {navStation && <NavPanel station={navStation} isEvent={!!navEvent} isPlace={!!navPlace} onClose={closeNav} onRoute={onRoute} />}

      <LocationIntro />

      {eventsOpen && (
        <div className="md:hidden">
          <Sheet title="Upcoming events" onClose={() => setEventsOpen(false)} backdrop>
            <EventsList events={events} now={eventsNow} selectedId={selectedEventId} onOpen={pickEvent} />
          </Sheet>
        </div>
      )}

      {placesOpen && (
        <div className="md:hidden">
          <Sheet title="Places to visit" onClose={() => setPlacesOpen(false)} backdrop>
            <PlacesList places={places} selectedId={selectedPlaceId} onOpen={pickPlace} />
            <button onClick={onOpenPlaces} className="mt-3 w-full rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime">See all in the Places tab</button>
          </Sheet>
        </div>
      )}

      {listOpen && (
        <div className="md:hidden">
          <Sheet title="Nearby stations" onClose={() => setListOpen(false)} backdrop>
            <NearbyList stations={visible} selectedId={selectedId} onSelect={pick} />
          </Sheet>
        </div>
      )}
    </div>
  );
}
