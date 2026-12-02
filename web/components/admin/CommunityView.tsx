"use client";

import { useState } from "react";
import { Eye, EyeOff, Star, Trash2 } from "lucide-react";
import { Card, Chip, ConfirmModal, btnGhost } from "./ui";
import { useAdmin } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { fmtDate, fmtTime } from "@/lib/validate";

/** What customers have posted: memories and ratings. Hide or remove anything that doesn't belong. */
export default function CommunityView({ onToast }: { onToast: (m: string) => void }) {
  const { posts, reviews, moderatePost, deleteReview } = useAdmin();
  const [del, setDel] = useState<{ kind: "post" | "review"; id: string; what: string } | null>(null);
  const flagged = posts.filter((p) => p.reports > 0 || p.status === "hidden");

  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-sm text-muted">
        Customers can post pictures and a few words about places and events, and rate them. A memory that three people report is hidden until you look at it. You can hide, show or delete any of them.
      </p>

      <Card title={`Needs a look (${flagged.length})`}>
        {flagged.length === 0 ? <p className="text-sm text-muted">Nothing reported.</p> : (
          <ul className="space-y-2">
            {flagged.map((p) => (
              <li key={p.id} className="rounded-2xl bg-raised p-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{p.author}</span> <span className="text-muted">on {p.target}</span>
                  <Chip tone="warn">{p.reports} report{p.reports === 1 ? "" : "s"}</Chip>
                  {p.status === "hidden" && <Chip>Hidden</Chip>}
                </p>
                <p className="mt-1">{p.text || <span className="text-muted">(pictures only: {p.photos})</span>}</p>
                <div className="mt-2 flex gap-2">
                  <button onClick={async () => { const r = await moderatePost(p.id, p.status === "hidden" ? "show" : "hide"); onToast(r.ok ? (p.status === "hidden" ? "Shown again" : "Hidden") : r.reason); }} className={cn(btnGhost, "flex items-center gap-2 !px-4 !py-2")}>
                    {p.status === "hidden" ? <><Eye size={14} /> Show again</> : <><EyeOff size={14} /> Hide</>}
                  </button>
                  <button onClick={() => setDel({ kind: "post", id: p.id, what: "this memory" })} className={cn(btnGhost, "flex items-center gap-2 !px-4 !py-2 hover:!border-bad hover:text-bad")}><Trash2 size={14} /> Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Latest memories">
        {posts.length === 0 ? <p className="text-sm text-muted">No memories yet.</p> : (
          <ul className="divide-y divide-line text-sm">
            {posts.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="font-bold">{p.author}</span> <span className="text-muted">on {p.target} · {fmtDate(p.at)} {fmtTime(p.at)}</span>
                  <span className="block">{p.text || <span className="text-muted">(pictures only)</span>}{p.photos > 0 && <span className="text-muted"> · {p.photos} picture{p.photos === 1 ? "" : "s"}</span>}</span>
                </span>
                <span className="flex shrink-0 gap-1.5">
                  {p.status === "hidden" && <Chip>Hidden</Chip>}
                  <button aria-label="Delete memory" onClick={() => setDel({ kind: "post", id: p.id, what: "this memory" })} className="grid h-9 w-9 place-items-center rounded-full border border-line hover:border-bad hover:text-bad"><Trash2 size={15} /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Latest ratings and comments">
        {reviews.length === 0 ? <p className="text-sm text-muted">No ratings yet.</p> : (
          <ul className="divide-y divide-line text-sm">
            {reviews.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="font-bold">{r.author}</span> <span className="text-muted">on {r.target}</span>
                  <span className="mt-0.5 flex items-center gap-0.5 text-sun">{Array.from({ length: r.rating }, (_, i) => <Star key={i} size={13} fill="currentColor" />)}</span>
                  {r.comment && <span className="block">{r.comment}</span>}
                </span>
                <button aria-label="Delete rating" onClick={() => setDel({ kind: "review", id: r.id, what: "this rating" })} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line hover:border-bad hover:text-bad"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {del && (
        <ConfirmModal
          title={`Delete ${del.what}?`}
          body="It is removed for everyone. This can't be undone."
          confirmLabel="Delete"
          danger
          onClose={() => setDel(null)}
          onConfirm={async () => {
            const r = del.kind === "post" ? await moderatePost(del.id, "delete") : await deleteReview(del.id);
            if (!r.ok) return r.reason;
            onToast("Deleted");
          }}
        />
      )}
    </div>
  );
}
