"use client";

import Avatar from "@/components/shared/Avatar";
import type { PersonLite } from "@/lib/appTypes";
import { usePeople } from "@/lib/people";
import { cn } from "@/lib/cn";

/** A small badge next to a name when the person is a friend or someone you follow. */
export function RelationBadge({ id, className }: { id: string; className?: string }) {
  const r = usePeople().relation(id);
  if (r.self || (!r.friend && !r.following)) return null;
  return (
    <span className={cn("shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold", r.friend ? "bg-lime text-ink" : "bg-raised text-muted", className)}>
      {r.friend ? "Friend" : "Following"}
    </span>
  );
}

/** A person's name that opens their profile when tapped. */
export function PersonLink({ id, name, className }: { id: string; name: string; className?: string }) {
  const p = usePeople();
  return (
    <button onClick={() => p.openProfile(id)} className={cn("min-w-0 truncate text-left font-bold hover:underline", className)} aria-label={`Open ${name}'s profile`}>
      {name}
    </button>
  );
}

/** A row of overlapping faces, with "+2" when there are more than shown. */
export function Faces({ people, size = 24, extra = 0 }: { people: PersonLite[]; size?: number; extra?: number }) {
  return (
    <span className="inline-flex items-center" aria-hidden="true">
      {people.slice(0, 4).map((f, i) => (
        <span key={f.id} className={cn("rounded-full border-2 border-surface", i > 0 && "-ml-2")}>
          <Avatar id={f.tone} size={size} />
        </span>
      ))}
      {extra > 0 && <span className="-ml-2 grid place-items-center rounded-full border-2 border-surface bg-raised px-1.5 text-[10px] font-bold" style={{ height: size + 4, minWidth: size + 4 }}>+{extra}</span>}
    </span>
  );
}

/** "Tendai M. and 2 friends are going" with their faces. Nothing when no friends are involved. */
export function FriendsLine({ friends, verb = "going", compact = false }: { friends: PersonLite[]; going?: number; verb?: string; compact?: boolean }) {
  if (friends.length === 0) return null;
  const first = friends[0].name;
  const rest = friends.length - 1;
  const text = rest > 0 ? `${first} and ${rest} friend${rest === 1 ? "" : "s"} ${verb}` : `${first} ${verb}`;
  return (
    <span className={cn("flex items-center gap-2", compact ? "text-[11px]" : "text-sm")}>
      <Faces people={friends} size={compact ? 18 : 24} />
      <span className="min-w-0 truncate font-semibold text-muted">{text}</span>
    </span>
  );
}
