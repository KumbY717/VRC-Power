"use client";

import { useState } from "react";
import { Landmark, MapPin, Martini, Mountain, ShoppingBag, Smile, Tent, TreePalm, Trees, UtensilsCrossed } from "lucide-react";
import type { PlaceCategory, PlaceDto } from "@/lib/appTypes";
import { cn } from "@/lib/cn";
import { coverUrl, placeGradient } from "@/lib/placeInfo";

type Icon = React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
const ICON: Record<PlaceCategory, Icon> = {
  resort: TreePalm,
  park: Trees,
  food: UtensilsCrossed,
  family: Smile,
  nature: Mountain,
  landmark: Landmark,
  nightlife: Martini,
  shopping: ShoppingBag,
  other: MapPin,
};

export const PlaceCategoryIcon = ({ category, size = 16, className }: { category: PlaceCategory; size?: number; className?: string }) => {
  const I = ICON[category] ?? Tent;
  return <I size={size} className={className} />;
};

/** The place's cover picture, filling its parent. With no picture a coloured stand-in carries the name. */
export default function PlaceCover({
  place,
  className,
  titleOnPlaceholder = true,
  src,
  compact = false,
}: {
  place: Pick<PlaceDto, "id" | "name" | "category" | "coverVer">;
  className?: string;
  titleOnPlaceholder?: boolean;
  /** a picture that isn't saved yet (admin preview) */
  src?: string | null;
  /** a small round thumbnail: the stand-in shows its icon in the middle */
  compact?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = src ?? coverUrl(place);
  const I = ICON[place.category] ?? Tent;
  if (url && failed !== url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" draggable={false} onError={() => setFailed(url)} className={cn("h-full w-full object-cover", className)} />
    );
  }
  return (
    <div className={cn("relative flex h-full w-full items-center justify-center overflow-hidden text-white", className)} style={{ backgroundImage: placeGradient(place.category) }} aria-hidden="true">
      {compact ? <I size={20} strokeWidth={2} className="relative" /> : <I size={64} strokeWidth={1.5} className="absolute -bottom-3 -right-3 opacity-25" />}
      {titleOnPlaceholder && <span className="relative line-clamp-3 px-3 text-center font-heading text-sm font-bold leading-tight drop-shadow">{place.name}</span>}
    </div>
  );
}
