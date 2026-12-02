"use client";

import { useState } from "react";
import { CalendarDays, Music, PartyPopper, Presentation, Trophy, UtensilsCrossed, Users } from "lucide-react";
import type { EventCategory, EventDto } from "@/lib/appTypes";
import { posterGradient, posterUrl } from "@/lib/eventInfo";
import { cn } from "@/lib/cn";

const ICON: Record<EventCategory, React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>> = {
  music: Music,
  expo: Presentation,
  sport: Trophy,
  festival: PartyPopper,
  food: UtensilsCrossed,
  community: Users,
  other: CalendarDays,
};

export const CategoryIcon = ({ category, size = 16, className }: { category: EventCategory; size?: number; className?: string }) => {
  const I = ICON[category] ?? CalendarDays;
  return <I size={size} className={className} />;
};

/**
 * The event's poster, filling its parent (the parent sets the size and shape). When no poster was uploaded, or it
 * can't be loaded, a coloured stand-in is drawn with the event's name on it.
 */
export default function EventPoster({
  event,
  className,
  fit = "cover",
  titleOnPlaceholder = true,
  src,
}: {
  event: Pick<EventDto, "id" | "title" | "category" | "posterVer">;
  className?: string;
  fit?: "cover" | "contain";
  titleOnPlaceholder?: boolean;
  /** a picture that isn't saved yet (admin preview) */
  src?: string | null;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = src ?? posterUrl(event);
  const I = ICON[event.category] ?? CalendarDays;
  if (url && failed !== url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" draggable={false} onError={() => setFailed(url)} className={cn("h-full w-full", fit === "cover" ? "object-cover" : "object-contain", className)} />
    );
  }
  return (
    <div className={cn("relative flex h-full w-full items-center justify-center overflow-hidden text-white", className)} style={{ backgroundImage: posterGradient(event.category) }} aria-hidden="true">
      <I size={64} strokeWidth={1.5} className="absolute -bottom-3 -right-3 opacity-25" />
      {titleOnPlaceholder && <span className="relative line-clamp-3 px-3 text-center font-heading text-sm font-bold leading-tight drop-shadow">{event.title}</span>}
    </div>
  );
}
