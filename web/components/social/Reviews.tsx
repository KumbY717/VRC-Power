"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import Avatar from "@/components/shared/Avatar";
import { PersonLink, RelationBadge } from "@/components/people/Person";
import { StarPicker, StarRow } from "./Stars";
import type { useSocial } from "@/lib/social";
import { cn } from "@/lib/cn";
import { ago } from "@/lib/events";

/** Average and bars, a place to give your own stars, and what others wrote. */
export default function Reviews({
  social,
  canRate,
  notYet,
  now,
  onToast,
}: {
  social: ReturnType<typeof useSocial>;
  canRate: boolean;
  /** shown instead of the form when rating isn't open yet (an event that hasn't started) */
  notYet?: string;
  now: number;
  onToast: (m: string) => void;
}) {
  const { data } = social;
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const mineKey = data?.mine ? `${data.mine.rating}|${data.mine.comment}` : "";
  useEffect(() => {
    setStars(data?.mine?.rating ?? 0);
    setComment(data?.mine?.comment ?? "");
    setEditing(false);
  }, [mineKey]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send() {
    if (stars < 1 || busy) return;
    setBusy(true);
    setError("");
    const r = await social.rate(stars, comment.trim());
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    setEditing(false);
    onToast("Thanks, your rating is in");
  }

  async function remove() {
    const r = await social.removeReview();
    if (!r.ok) return setError(r.reason);
    setStars(0);
    setComment("");
    onToast("Your rating was removed");
  }

  if (!data) return <p className="text-sm text-muted">{social.error || "Loading ratings…"}</p>;
  const { summary } = data;
  const showForm = canRate && (!data.mine || editing);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5">
        <div className="text-center">
          <p className="font-heading text-5xl font-bold leading-none">{summary.count > 0 ? summary.avg.toFixed(1) : "–"}</p>
          <StarRow value={summary.avg} size={13} className="mt-1.5" />
          <p className="mt-1 text-xs text-muted">{summary.count} rating{summary.count === 1 ? "" : "s"}</p>
        </div>
        <ul className="min-w-0 flex-1 space-y-1" aria-label="Ratings breakdown">
          {[5, 4, 3, 2, 1].map((n) => {
            const c = summary.dist[n - 1] ?? 0;
            return (
              <li key={n} className="flex items-center gap-2 text-xs">
                <span className="w-3 text-right font-bold">{n}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
                  <span className="block h-full rounded-full bg-sun" style={{ width: `${summary.count ? (c / summary.count) * 100 : 0}%` }} />
                </span>
                <span className="w-5 text-muted">{c}</span>
              </li>
            );
          })}
        </ul>
      </div>

      {showForm && (
        <div className="space-y-2 rounded-2xl bg-raised/70 p-4">
          <p className="font-bold">{data.mine ? "Change your rating" : "How was it?"}</p>
          <StarPicker value={stars} onChange={setStars} disabled={busy} />
          <label className="block text-sm font-semibold">
            <span className="sr-only">Comment</span>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={400}
              rows={3}
              placeholder="Say a little about it (optional)"
              className="w-full resize-none rounded-2xl border-2 border-line bg-surface px-4 py-3 text-base font-normal outline-none focus:border-lime"
            />
          </label>
          {error && <p className="text-sm font-semibold text-bad" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button onClick={send} disabled={stars < 1 || busy} className="rounded-full bg-lime px-6 py-2.5 text-sm font-bold text-ink disabled:opacity-50">{busy ? "Sending…" : "Send rating"}</button>
            {editing && <button onClick={() => setEditing(false)} className="rounded-full border-2 border-line px-5 py-2.5 text-sm font-bold">Cancel</button>}
          </div>
        </div>
      )}
      {!canRate && notYet && <p className="rounded-2xl bg-raised/70 p-4 text-sm text-muted">{notYet}</p>}
      {canRate && data.mine && !editing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-raised/70 px-4 py-3 text-sm">
          <span className="flex items-center gap-2 font-bold">Your rating <StarRow value={data.mine.rating} size={14} /></span>
          <span className="flex gap-3 font-bold">
            <button onClick={() => setEditing(true)} className="text-lime underline">Change</button>
            <button onClick={remove} className="text-bad underline">Remove</button>
          </span>
        </div>
      )}

      {data.reviews.filter((r) => r.comment || !r.mine).length > 0 && (
        <ul className="space-y-3">
          {data.reviews.map((r) => (
            <li key={r.id} className="flex gap-3">
              <Avatar id={r.tone} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm">
                  {r.mine ? <span className="font-bold">You</span> : <><PersonLink id={r.authorId} name={r.author} /><RelationBadge id={r.authorId} /></>}
                  <StarRow value={r.rating} size={12} />
                  <span className="text-xs text-muted">{ago(r.at, now)}</span>
                </p>
                {r.comment && <p className="mt-0.5 whitespace-pre-line break-words text-sm">{r.comment}</p>}
              </div>
              {r.mine && (
                <button onClick={remove} aria-label="Remove my rating" className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:text-bad")}>
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
