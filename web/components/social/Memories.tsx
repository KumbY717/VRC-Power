"use client";

import { useState } from "react";
import { Camera, Heart, ImageIcon, Play } from "lucide-react";
import Avatar from "@/components/shared/Avatar";
import Composer from "./Composer";
import { PersonLink, RelationBadge } from "@/components/people/Person";
import { usePeople } from "@/lib/people";
import StoryViewer from "./StoryViewer";
import { ago } from "@/lib/events";
import type { useSocial } from "@/lib/social";
import { photoUrl } from "@/lib/social";
import { cn } from "@/lib/cn";

/** What other people posted about this place or event, and a button to add your own. Tap one to watch it like a story. */
export default function Memories({
  social,
  title,
  canPost,
  notYet,
  now,
  onToast,
}: {
  social: ReturnType<typeof useSocial>;
  title: string;
  canPost: boolean;
  notYet?: string;
  now: number;
  onToast: (m: string) => void;
}) {
  const [composing, setComposing] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [circle, setCircle] = useState(false); // only memories from friends and people you follow
  const people = usePeople();
  const all = social.data?.posts ?? [];
  const hasCircle = all.some((p) => !p.mine && people.connected(p.authorId));
  const posts = circle ? all.filter((p) => p.mine || people.connected(p.authorId)) : all;

  return (
    <div className="space-y-4">
      {canPost ? (
        composing ? (
          <Composer
            social={social}
            placeholder="What made it special? Share a few words and up to 5 pictures."
            onCancel={() => setComposing(false)}
            onDone={() => {
              setComposing(false);
              onToast("Memory posted");
            }}
          />
        ) : (
          <button onClick={() => setComposing(true)} className="flex w-full items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105">
            <Camera size={18} /> Share a memory
          </button>
        )
      ) : (
        notYet && <p className="rounded-2xl bg-raised/70 p-4 text-sm text-muted">{notYet}</p>
      )}

      {!social.data && <p className="text-sm text-muted">{social.error || "Loading memories…"}</p>}
      {social.data && posts.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-sm text-muted">
          <ImageIcon size={28} className="mx-auto mb-2 text-lime" />
          No memories yet. {canPost ? "Be the first to share one." : ""}
        </div>
      )}

      {(hasCircle || circle) && (
        <div className="flex gap-2" role="group" aria-label="Whose memories">
          {([[false, "Everyone"], [true, "Friends & following"]] as const).map(([v, label]) => (
            <button key={label} onClick={() => setCircle(v)} aria-pressed={circle === v} className={cn("rounded-full border-2 px-3.5 py-1.5 text-xs font-bold", circle === v ? "border-lime bg-lime text-ink" : "border-line text-muted hover:border-lime")}>{label}</button>
          ))}
        </div>
      )}

      {posts.length > 0 && (
        <ul className="grid grid-cols-2 gap-3">
          {posts.map((p) => (
            <li key={p.id}>
              <div className="overflow-hidden rounded-3xl border border-line bg-surface">
                <button onClick={() => setViewing(p.id)} aria-label={`Watch ${p.mine ? "your" : `${p.author}'s`} memory`} className="relative block aspect-[4/5] w-full overflow-hidden bg-raised text-left">
                  {p.photos > 0 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoUrl(p.id, 0)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="grid h-full w-full place-items-center bg-gradient-to-br from-lime/25 to-sky/25 p-4 text-center font-heading text-base font-bold leading-snug">
                      <span className="line-clamp-6">{p.text}</span>
                    </span>
                  )}
                  {p.photos > 1 && <span className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-white">1/{p.photos}</span>}
                  <span className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"><Play size={14} fill="currentColor" /></span>
                </button>
                <div className="space-y-1 p-3">
                  <p className="flex items-center gap-2 text-xs">
                    <Avatar id={p.tone} size={22} />
                    {p.mine ? <span className="min-w-0 flex-1 truncate font-bold">You</span> : <><PersonLink id={p.authorId} name={p.author} className="min-w-0 max-w-full" /><RelationBadge id={p.authorId} /><span className="flex-1" /></>}
                    <span className="shrink-0 text-muted">{ago(p.at, now)}</span>
                  </p>
                  {p.photos > 0 && p.text && <p className="line-clamp-2 text-sm">{p.text}</p>}
                  <button
                    onClick={() => void social.like(p.id, !p.liked)}
                    aria-pressed={p.liked}
                    aria-label={p.liked ? "Unlike" : "Like"}
                    className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-xs font-bold", p.liked ? "text-[#e11d6a]" : "text-muted hover:text-fg")}
                  >
                    <Heart size={16} fill={p.liked ? "currentColor" : "none"} /> {p.likes}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {viewing && (
        <StoryViewer
          title={title}
          posts={posts}
          startId={viewing}
          now={now}
          onClose={() => setViewing(null)}
          onLike={(id, on) => void social.like(id, on)}
          onReport={async (id) => {
            const r = await social.report(id);
            return r.ok ? null : r.reason;
          }}
          onDelete={async (id) => {
            const r = await social.removePost(id);
            if (r.ok) onToast("Memory deleted");
            return r.ok ? null : r.reason;
          }}
        />
      )}
    </div>
  );
}
