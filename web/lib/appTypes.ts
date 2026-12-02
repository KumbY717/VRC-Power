// The shapes the server sends and the app shows. Money here is in dollars (credits); the database keeps cents.

// refunds and admin adjustments are added when the admin dashboard goes live
export type TxnKind = "rental" | "topup" | "purchase" | "overdue" | "gift" | "family";

export type TxnDto = {
  id: string;
  kind: TxnKind;
  title: string;
  /** positive = credits in, negative = credits out */
  amount: number;
  at: number;
  note?: string;
};

export type RentalDto = {
  id: string;
  stationId: string;
  stationName: string;
  /** 1-based slot number shown to the user */
  slot: number;
  serial: string;
  startCharge: number;
  startedAt: number;
  /** the terms this rental started under: dollars per hour, hours until it becomes a purchase, dollars forfeited */
  rate: number;
  overdueHours: number;
  outright: number;
};

export type StationInventory = {
  id: string;
  /** text on the QR sticker */
  code: string;
  name: string;
  venue: string;
  address: string;
  lat: number;
  lng: number;
  status: "online" | "offline";
  /** one entry per slot: charge % of the docked power bank, or null when empty */
  slots: (number | null)[];
};

export type ReceiptDto = {
  rental: RentalDto;
  hours: number;
  durationMs: number;
  charged: number;
  returnedAt: string;
  balanceAfter: number;
};

export type StateDto = {
  /** server clock, so the timer is right even if the phone's clock is wrong */
  now: number;
  accountCode: string;
  balance: number;
  cash: number;
  promo: number;
  rental: RentalDto | null;
  history: TxnDto[];
  stations: StationInventory[];
  notice: { stationName: string; amount: number } | null;
};

/* ------------------------------------------------------------------ agent app */

export type AgentEntryDto = {
  id: string;
  kind: "topup" | "sale";
  /** customer code, e.g. USER-482193 */
  customer: string;
  customerName: string;
  /** cash received = credits sent */
  amount: number;
  commission: number;
  at: number;
};

export type ReportDto = {
  id: string;
  startedAt: number;
  endedAt: number;
  assigned: number;
  given: number;
  expectedCash: number;
  countedCash: number;
  diff: number;
  txnCount: number;
  earned: number;
};

export type AgentStateDto = {
  now: number;
  profile: {
    name: string;
    venue: string;
    event: string;
    stationIds: string[];
    baseAllowance: number;
    /** 0.05 = 5% of every cash top-up */
    commissionRate: number;
    saleBonus: number;
  };
  /** credits still available to hand out */
  float: number;
  shift: {
    id: string;
    startedAt: number;
    /** float when the shift started */
    assigned: number;
    entries: AgentEntryDto[];
    given: number;
    commissionTotal: number;
    earned: number;
  } | null;
  reports: ReportDto[];
  /** earnings for the 6 days before today */
  week: { d: string; v: number }[];
  payouts: { id: string; at: number; amount: number; note: string }[];
  /** development only: customer codes to try the scanner with */
  demoCustomers: string[];
  /** the stations this agent works at, with what is in them now */
  stations: StationInventory[];
};

/* ------------------------------------------------------------------ admin dashboard */

export type AdminRulesDto = {
  ratePerHour: number;
  minBalance: number;
  outrightPrice: number;
  overdueHours: number;
  /** percent of cash top-ups, e.g. 5 */
  commissionPct: number;
  baseAllowance: number;
  saleBonus: number;
};

export type AdminAgentDto = {
  id: string;
  name: string;
  phone: string;
  venue: string;
  event: string;
  stationIds: string[];
  active: boolean;
  onShift: boolean;
  floatLeft: number;
  /** the float the agent started the current (or last) shift with, for the bar */
  floatAssigned: number;
  /** cash count difference of the last shifts, newest first (0 = matched) */
  recon: number[];
  earnedTotal: number;
  paidTotal: number;
  /** earned but not yet paid */
  owed: number;
  payouts: { id: string; at: number; amount: number; note: string }[];
};

export type AdminCustomerDto = {
  id: string;
  code: string;
  name: string;
  email: string;
  /** optional: customers add it themselves in Settings */
  phone: string;
  /** credits bought with real money (refundable) */
  cash: number;
  /** promo / voucher credits (never refundable) */
  promo: number;
  rentals: number;
  /** has had a power bank turned into a purchase */
  flagged: boolean;
  active: boolean;
  joinedAt: number;
};

export type AdminRentalDto = {
  id: string;
  customer: string;
  customerName: string;
  station: string;
  slot: number;
  serial: string;
  startedAt: number;
  endedAt?: number;
  returnedAt?: string;
  status: "active" | "returned" | "converted";
  overdueHours: number;
  outright: number;
};

export type AdminTopupDto = { id: string; ref: string; customer: string; customerName: string; method: string; amount: number; at: number };
export type AdminAuditDto = { id: string; at: number; actor: string; action: string; target: string; detail: string };
export type AdminSessionDto = { id: string; who: string; role: string; device: string; ip: string; lastSeen: number; current: boolean };

export type AdminStationDto = {
  id: string;
  code: string;
  name: string;
  venue: string;
  address: string;
  lat: number;
  lng: number;
  /** false while the position is still the starting placeholder */
  placed: boolean;
  status: "online" | "offline";
  /** per slot: the power bank in it, or null when empty */
  slots: ({ serial: string; charge: number } | null)[];
};

export type AdminCommandDto = { id: string; station: string; slot: number; status: string; reason: string; by: string; at: number };

export type AdminStateDto = {
  now: number;
  rules: AdminRulesDto;
  counts: { customers: number; activeRentals: number; agentsOnShift: number; agentsActive: number };
  /** credits owed to customers, in dollars */
  outstanding: number;
  /** cash top-ups per day for the last 14 days, oldest first */
  revenue: number[];
  agents: AdminAgentDto[];
  /** the newest customers; use the search for the rest */
  customers: AdminCustomerDto[];
  rentals: AdminRentalDto[];
  topups: AdminTopupDto[];
  payments: AdminPaymentDto[];
  audit: AdminAuditDto[];
  sessions: AdminSessionDto[];
  stations: AdminStationDto[];
  commands: AdminCommandDto[];
  events: AdminEventDto[];
  places: AdminPlaceDto[];
  posts: AdminPostDto[];
  reviews: AdminReviewDto[];
};

/* ------------------------------------------------------------------ payments (Paynow) */

export type PaymentDto = {
  ref: string;
  status: "pending" | "paid" | "failed" | "cancelled";
  amount: number;
  method: "ecocash" | "innbucks" | "paygo" | "onemoney" | "card";
  /** what to tell the payer while they approve on their phone */
  instructions: string | null;
  /** PayGo payments: the Paynow page to send the payer to */
  redirectUrl: string | null;
  /** InnBucks: the code to approve in the InnBucks app, and when it expires (as Paynow wrote it) */
  authCode: string | null;
  authExpires: string | null;
  /** plain-words reason when it failed */
  message: string | null;
  /** true only in development: Paynow is being pretended */
  simulated: boolean;
};

export type AdminPaymentDto = {
  ref: string;
  paynowRef: string;
  customer: string;
  customerName: string;
  method: string;
  amount: number;
  status: "pending" | "paid" | "failed" | "cancelled";
  paynowStatus: string;
  /** a problem a person should look at, in plain words */
  flag: string | null;
  error: string | null;
  at: number;
};

/* ------------------------------------------------------------------ events and notifications */

export type EventCategory = "music" | "expo" | "sport" | "festival" | "food" | "community" | "other";

export type EventDto = {
  id: string;
  title: string;
  category: EventCategory;
  venue: string;
  address: string;
  lat: number;
  lng: number;
  startsAt: number;
  endsAt: number;
  summary: string;
  description: string;
  price: string;
  sponsor: string;
  /** a paid-for advert: always shown with a "Promoted" label */
  promoted: boolean;
  link: string;
  stationIds: string[];
  /** 0 = no poster uploaded (a coloured placeholder is drawn instead) */
  posterVer: number;
  /** how many people said they are going, and whether this person did */
  going: number;
  goingMe: boolean;
  /** the reminder this person asked for, if any */
  remind: RemindKey | null;
  rating: RatingSummary;
  /** friends of this person who are going (up to 5) */
  friends: PersonLite[];
  /** set for a personal event (made by a customer): it only shows in the calendar */
  personal: PersonalInfo | null;
};

/** Who made a personal event and who can see it. */
export type PersonalInfo = { ownerId: string; owner: string; tone: number; mine: boolean; visibility: "private" | "friends" | "family" };

export type RemindKey = "1h" | "3h" | "1d";
export type RatingSummary = { avg: number; count: number };

export type AdminEventDto = Omit<EventDto, "goingMe" | "remind" | "friends" | "personal"> & { status: "published" | "hidden"; createdAt: number };

export type NotificationDto = {
  id: string;
  kind: "event" | "place" | "reminder" | "friend" | "follow" | "family" | "info";
  title: string;
  body: string;
  eventId: string | null;
  placeId: string | null;
  /** the person a friend or follow notification is about */
  personId: string | null;
  at: number;
  unread: boolean;
};

/* ------------------------------------------------------------------ places and community */

export type PlaceCategory = "resort" | "park" | "food" | "family" | "nature" | "landmark" | "nightlife" | "shopping" | "other";
export type TargetKind = "place" | "event";

export type PlaceDto = {
  id: string;
  name: string;
  category: PlaceCategory;
  summary: string;
  description: string;
  address: string;
  lat: number;
  lng: number;
  hours: string;
  price: string;
  phone: string;
  link: string;
  stationIds: string[];
  featured: boolean;
  /** 0 = no cover picture uploaded (a coloured placeholder is drawn instead) */
  coverVer: number;
  rating: RatingSummary;
  /** how many memories people have posted */
  memories: number;
  saved: boolean;
  /** friends of this person who saved it (up to 5) */
  friends: PersonLite[];
};

export type AdminPlaceDto = Omit<PlaceDto, "saved" | "friends"> & { status: "published" | "hidden"; createdAt: number };

export type SocialReviewDto = { id: string; authorId: string; author: string; tone: number; rating: number; comment: string; at: number; mine: boolean };
export type SocialPostDto = { id: string; authorId: string; author: string; tone: number; text: string; at: number; photos: number; likes: number; liked: boolean; mine: boolean };
export type SocialDto = {
  summary: RatingSummary & { dist: number[] };
  mine: { rating: number; comment: string } | null;
  reviews: SocialReviewDto[];
  posts: SocialPostDto[];
};
/** A row in the stories strip: a place or event that has fresh memories. */
export type StoryGroupDto = { kind: TargetKind; id: string; title: string; category: string; count: number; latestAt: number; /** some of these memories are from people you follow */ fromFollowed: boolean };

export type AdminPostDto = { id: string; author: string; kind: TargetKind; target: string; text: string; photos: number; reports: number; status: "visible" | "hidden"; at: number };
export type AdminReviewDto = { id: string; author: string; kind: TargetKind; target: string; rating: number; comment: string; at: number };

/* ------------------------------------------------------------------ people: follows, friends, profiles */

/** What other people see of someone: a short name ("Tendai M.") and the colour and face made from their id. */
export type PersonLite = { id: string; name: string; tone: number };
/** The friend tag is only shown to the person themselves and their friends. */
export type PersonDto = PersonLite & { tag?: string; /** in my family: counts as a friend automatically */ kin?: boolean };

export type PeopleState = {
  me: PersonDto & { tag: string };
  friends: PersonDto[];
  /** requests other people sent to me, and the ones I sent */
  incoming: PersonDto[];
  outgoing: PersonDto[];
  following: PersonDto[];
  followers: PersonDto[];
};

export type ProfileMemoryDto = { id: string; kind: TargetKind; targetId: string; title: string; text: string; photos: number; at: number };
export type ProfilePlanDto = { id: string; title: string; venue: string; startsAt: number; endsAt: number; category: EventCategory };
export type PersonProfileDto = {
  person: PersonDto;
  self: boolean;
  friend: boolean;
  requestSent: boolean;
  requestReceived: boolean;
  following: boolean;
  followsYou: boolean;
  counts: { followers: number; following: number; friends: number };
  memories: ProfileMemoryDto[];
  /** public events they said they're going to; only friends get to see these */
  plans: ProfilePlanDto[];
};

/* ------------------------------------------------------------------ chat and families */

export type ChatKind = "text" | "photo" | "moment" | "credits" | "event" | "place" | "station";
/** What a shared event, place, power bank station or memory looked like when it was looked up. */
export type ChatCardDto = { title: string; sub: string; category?: string; startsAt?: number; endsAt?: number; photos?: number; /** a memory: the place or event it was posted at */ target?: { kind: "event" | "place"; id: string } };
export type MessageDto = {
  id: string;
  mine: boolean;
  from: PersonLite;
  kind: ChatKind;
  text: string;
  refId: string | null;
  /** dollars, for a credits message */
  amount: number | null;
  photo: boolean;
  at: number;
  card: ChatCardDto | null;
};
export type ThreadHead = { key: string; kind: "dm" | "family"; id: string; name: string; tone: number; tag?: string; kin: boolean };
export type ThreadDto = ThreadHead & { last: MessageDto | null; unread: number };
export type ChatListDto = { threads: ThreadDto[]; unread: number };
export type ThreadViewDto = { thread: ThreadHead; messages: MessageDto[] };

export type FamilyMemberDto = PersonDto & { role: "owner" | "member"; status: "invited" | "active" };
export type FamilyLogDto = { id: string; who: string; kind: "deposit" | "withdraw" | "join" | "leave" | "remove"; amount: number; at: number };
export type FamilyDto = { id: string; name: string; ownerId: string; pool: number; members: FamilyMemberDto[]; log: FamilyLogDto[]; me: "owner" | "member" };
export type FamilyInviteDto = { familyId: string; name: string; from: PersonLite; members: number };
export type FamilyState = { family: FamilyDto | null; invites: FamilyInviteDto[] };
