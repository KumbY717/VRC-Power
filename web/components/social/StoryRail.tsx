"use client";

import { useState } from "react";
import { Camera, Users } from "lucide-react";
import StoryViewer from "./StoryViewer";
import { PlaceCategoryIcon } from "@/components/places/PlaceCover";
import { CategoryIcon } from "@/components/events/EventPoster";
import type { EventCategory, PlaceCategory, StoryGroupDto } from "@/lib/appTypes";
import { placeGradient } from "@/lib/placeInfo";
import { posterGradient } from "@/lib/eventInfo";
import { useSocial, useStories } from "@/lib/social";

function Group({ g, now, onNext, onClose, onOpen }: { g: StoryGroupDto; now: number; onNext: () => void; onClose: () => void; onOpen: () => void }) {
  const social = useSocial(g.kind, g.id);
  if (!social.data) return null;
  return (
    <StoryViewer
      title={g.title}
      posts={social.data.posts}
      now={now}
      onClose={onClose}
      onEnd={onNext}
      onLike={(id, on) => void social.like(id, on)}
      onReport={async (id) => {
        const r = await social.report(id);
        return r.ok ? null : r.reason;
      }}
      onDelete={async (id) => {
        const r = await social.removePost(id);
        return r.ok ? null : r.reason;
      }}
      onOpen={onOpen}
      openLabel={g.kind === "place" ? "See the place" : "See the event"}
    />
  );
}

/** A row of round buttons, one per place or event with fresh memories. Tap one to watch, then tap on to the next. */
export default function StoryRail({ kind, now, onOpen }: { kind?: "place" | "event"; now: number; onOpen: (g: StoryGroupDto) => void }) {
  const { groups: all } = useStories();
  const groups = kind ? all.filter((g) => g.kind === kind) : all;
  const [open, setOpen] = useState<number | null>(null);
  if (groups.length === 0) return null;
  const g = open !== null ? groups[open] : null;

  return (
    <>
      <div className="-mx-4 overflow-x-auto px-4 pb-1" role="region" aria-label="Fresh memories">
        <ul className="flex gap-4">
          {groups.map((x, i) => (
            <li key={`${x.kind}:${x.id}`} className="w-[4.5rem] shrink-0">
              <button onClick={() => setOpen(i)} className="group flex w-full flex-col items-center gap-1.5" aria-label={`Watch memories from ${x.title}, ${x.count}`}>
                <span className="relative rounded-full bg-gradient-to-tr from-lime via-sun to-[#ff5c8a] p-[3px]">
                  <span className="grid h-[3.75rem] w-[3.75rem] place-items-center rounded-full border-[3px] border-bg text-white" style={{ backgroundImage: x.kind === "place" ? placeGradient(x.category) : posterGradient(x.category as EventCategory) }}>
                    {x.kind === "place" ? <PlaceCategoryIcon category={x.category as PlaceCategory} size={22} /> : <CategoryIcon category={x.category as EventCategory} size={22} />}
                  </span>
                  {x.fromFollowed && <span className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full border-2 border-bg bg-lime text-ink" title="From people you follow"><Users size={12} /></span>}
                </span>
                <span className="line-clamp-2 w-full text-center text-[11px] font-semibold leading-tight">{x.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {g && (
        <Group
          key={`${g.kind}:${g.id}`}
          g={g}
          now={now}
          onClose={() => setOpen(null)}
          onNext={() => setOpen(open !== null && open + 1 < groups.length ? open + 1 : null)}
          onOpen={() => {
            setOpen(null);
            onOpen(g);
          }}
        />
      )}
    </>
  );
}

export const StoryHint = () => (
  <p className="flex items-center gap-2 text-xs text-muted"><Camera size={14} /> Memories shared by other people in the last two weeks.</p>
);
