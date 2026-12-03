/**
 * Launch switches. Nothing is deleted when a switch is off: the screens, API routes and database tables all stay,
 * the app just doesn't show them. Turn a switch on by setting its variable to "1" in the environment and redeploying
 * (NEXT_PUBLIC_ values are baked in at build time).
 *
 *   NEXT_PUBLIC_FEATURE_POWERBANKS=1  stations on the map, Scan, renting and buying, "power banks here" badges
 *   NEXT_PUBLIC_FEATURE_PAYMENTS=1    wallet balance, top-ups, payment methods, history, sending credits
 *
 * Power banks without payments makes no sense, so payments only count when power banks are on too is NOT enforced:
 * the two are independent, which lets you show the wallet before the stations arrive, or the other way round.
 */
export const FEATURES = {
  powerBanks: process.env.NEXT_PUBLIC_FEATURE_POWERBANKS === "1",
  payments: process.env.NEXT_PUBLIC_FEATURE_PAYMENTS === "1",
} as const;

export const COMING_SOON = {
  powerBanks: "Power bank rentals are coming soon.",
  payments: "Wallet and top-ups are coming soon.",
} as const;
