"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Flag, Heart, Trash2, X } from "lucide-react";
import Avatar from "@/components/shared/Avatar";
import { PersonLink, RelationBadge } from "@/components/people/Person";
import type { SocialPostDto } from "@/lib/appTypes";
import { ago } from "@/lib/events";
import { photoUrl } from "@/lib/social";
import { cn } from "@/lib/cn";

const TONES = [
  ["#0e7490", "#2563eb"],
  ["#15803d", "#65a30d"],
  ["#be185d", "#f97316"],
  ["#7c3aed", "#4f46e5"],
  ["#c2410c", "#b91c1c"],
  ["#047857", "#0891b2"],
];

type Slide = { post: SocialPostDto; photo: number | null; index: number; of: number };

/**
 * Memories one after another, full screen, like stories. Tap the right side (or press the right arrow) to go on,
 * the left to go back. Nothing moves by itself.
 */
export default function StoryViewer({
  title,
  posts,
  startId,
  now,
  onClose,
  onEnd,
  onLike,
  onReport,
  onDelete,
  onOpen,
  openLabel,
}: {
  title: string;
  posts: SocialPostDto[];
  startId?: string;
  now: number;
  onClose: () => void;
  /** called when the person taps past the last memory (the strip uses it to go to the next place) */
  onEnd?: () => void;
  onLike: (id: string, on: boolean) => void;
  onReport: (id: string) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
  onOpen?: () => void;
  openLabel?: string;
}) {
  const slides = useMemo<Slide[]>(
    () =>
      posts.flatMap((p): Slide[] =>
        p.photos > 0 ? Array.from({ length: p.photos }, (_, i) => ({ post: p, photo: i, index: i, of: p.photos })) : [{ post: p, photo: null, index: 0, of: 1 }]
      ),
    [posts]
  );
  const [at, setAt] = useState(() => Math.max(0, slides.findIndex((s) => s.post.id === startId)));
  const [note, setNote] = useState("");
  const slide = slides[Math.min(at, slides.length - 1)];

  const next = useCallback(() => {
    if (at + 1 >= slides.length) {
      if (onEnd) onEnd();
      else onClose();
    } else setAt(at + 1);
  }, [at, slides.length, onEnd, onClose]);
  const prev = useCallback(() => setAt((a) => Math.max(0, a - 1)), []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [next, prev, onClose]);

  useEffect(() => setNote(""), [at]);

  // slides are rebuilt when a post is deleted: keep the position in range
  useEffect(() => {
    if (slides.length === 0) onClose();
    else if (at >= slides.length) setAt(slides.length - 1);
  }, [slides.length, at, onClose]);

  if (!slide) return null;
  const { post } = slide;
  const [c1, c2] = TONES[post.tone % TONES.length];

  return (
    <div className="anim-fade fixed inset-0 z-[85] flex items-center justify-center bg-black" role="dialog" aria-modal="true" aria-label={`Memories from ${title}`}>
      <div className="relative h-full w-full max-w-md overflow-hidden bg-black md:h-[min(100dvh-2rem,48rem)] md:rounded-3xl">
        {slide.photo !== null ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`${post.id}-${slide.photo}`} src={photoUrl(post.id, slide.photo)} alt={post.text || `Memory by ${post.author}`} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-8 text-center text-white" style={{ backgroundImage: `linear-gradient(135deg, ${c1}, ${c2})` }}>
            <p className="font-heading text-2xl font-bold leading-snug">{post.text}</p>
          </div>
        )}

        {/* tap zones: left goes back, right goes on */}
        <button onClick={prev} aria-label="Previous" className="absolute inset-y-24 left-0 z-10 w-1/3 cursor-w-resize" />
        <button onClick={next} aria-label="Next" className="absolute inset-y-24 right-0 z-10 w-2/3 cursor-e-resize" />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 to-transparent px-3 pb-8 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex gap-1" aria-hidden="true">
            {Array.from({ length: slide.of }, (_, i) => (
              <span key={i} className={cn("h-1 flex-1 rounded-full", i <= slide.index ? "bg-white" : "bg-white/35")} />
            ))}
          </div>
          <div className="pointer-events-auto mt-3 flex items-center gap-3 text-white">
            <Avatar id={post.tone} size={36} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="flex items-center gap-2 text-sm font-bold">{post.mine ? "You" : <><PersonLink id={post.authorId} name={post.author} className="text-white" /><RelationBadge id={post.authorId} /></>}</p>
              <p className="truncate text-xs text-white/80">{title} · {ago(post.at, now)}</p>
            </div>
            <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-black/40 hover:bg-black/60">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-20 space-y-3 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-16 text-white">
          {slide.photo !== null && post.text && <p className="whitespace-pre-line break-words text-base font-semibold drop-shadow">{post.text}</p>}
          {note && <p className="text-sm font-semibold text-lime" role="status">{note}</p>}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onLike(post.id, !post.liked)}
              aria-pressed={post.liked}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-bold hover:bg-white/25"
            >
              <Heart size={18} className={post.liked ? "text-[#ff5c8a]" : ""} fill={post.liked ? "currentColor" : "none"} /> {post.likes}
            </button>
            {onOpen && (
              <button onClick={onOpen} className="h-11 rounded-full bg-lime px-5 text-sm font-bold text-ink">{openLabel ?? "Open"}</button>
            )}
            <span className="flex-1" />
            {post.mine ? (
              <button
                onClick={async () => {
                  const e = await onDelete(post.id);
                  if (e) setNote(e);
                }}
                aria-label="Delete this memory"
                className="grid h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <Trash2 size={18} />
              </button>
            ) : (
              <button
                onClick={async () => {
                  const e = await onReport(post.id);
                  setNote(e ?? "Thanks, we'll take a look.");
                }}
                aria-label="Report this memory"
                className="grid h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <Flag size={18} />
              </button>
            )}
            <button onClick={prev} disabled={at === 0} aria-label="Previous memory" className="hidden h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40 md:grid"><ChevronLeft size={20} /></button>
            <button onClick={next} aria-label="Next memory" className="hidden h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25 md:grid"><ChevronRight size={20} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
