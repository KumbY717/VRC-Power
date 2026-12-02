// Plain helpers for places, shared by the app and the server: categories, colours for the stand-in cover, ratings text.

import type { PlaceCategory } from "./appTypes";

export const PLACE_CATEGORIES: { id: PlaceCategory; label: string; plural: string; colors: [string, string] }[] = [
  { id: "resort", label: "Resort", plural: "Resorts", colors: ["#0e7490", "#2563eb"] },
  { id: "park", label: "Park", plural: "Parks", colors: ["#15803d", "#65a30d"] },
  { id: "food", label: "Food and drink", plural: "Food and drink", colors: ["#c2410c", "#b91c1c"] },
  { id: "family", label: "Family fun", plural: "Family fun", colors: ["#be185d", "#f97316"] },
  { id: "nature", label: "Nature", plural: "Nature", colors: ["#047857", "#0891b2"] },
  { id: "landmark", label: "Landmark", plural: "Landmarks", colors: ["#7c3aed", "#4f46e5"] },
  { id: "nightlife", label: "Nightlife", plural: "Nightlife", colors: ["#6d28d9", "#db2777"] },
  { id: "shopping", label: "Shopping", plural: "Shopping", colors: ["#b45309", "#ca8a04"] },
  { id: "other", label: "Place", plural: "Other", colors: ["#334155", "#0f766e"] },
];
export const PLACE_CATEGORY_IDS = PLACE_CATEGORIES.map((c) => c.id) as PlaceCategory[];
const byId = (c: string) => PLACE_CATEGORIES.find((x) => x.id === c) ?? PLACE_CATEGORIES[PLACE_CATEGORIES.length - 1];
export const placeCategoryLabel = (c: string) => byId(c).label;
export const placeGradient = (c: string) => `linear-gradient(135deg, ${byId(c).colors[0]}, ${byId(c).colors[1]})`;
export const placeColor = (c: string) => byId(c).colors[0];

export const coverUrl = (p: { id: string; coverVer: number }): string | null =>
  p.coverVer > 0 ? `/api/places/cover?id=${encodeURIComponent(p.id)}&v=${p.coverVer}` : null;

/** "4.6" for a rating average, "New" when nobody has rated yet. */
export const ratingText = (r: { avg: number; count: number }) => (r.count > 0 ? r.avg.toFixed(1) : "New");

/** "Tendai Moyo" -> "Tendai M." (other people only ever see this much of a name) */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Someone";
  if (parts.length === 1) return parts[0].slice(0, 20);
  return `${parts[0].slice(0, 16)} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
