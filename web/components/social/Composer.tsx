"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { memoryToJpeg } from "@/lib/photo";
import type { useSocial } from "@/lib/social";
import { cn } from "@/lib/cn";

type Shot = { blob: Blob; url: string };

/** Share a memory: up to 5 pictures and a few words. Pictures are shrunk on the phone before they are sent. */
export default function Composer({
  social,
  placeholder,
  onDone,
  onCancel,
}: {
  social: ReturnType<typeof useSocial>;
  placeholder: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    const u = urls.current;
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, []);

  async function add(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError("");
    const room = 5 - shots.length;
    const picked = Array.from(files).slice(0, room);
    if (files.length > room) setError(room === 0 ? "That's the 5 pictures." : `Only ${room} more fit. The rest were left out.`);
    const next: Shot[] = [];
    for (const f of picked) {
      try {
        const blob = await memoryToJpeg(f);
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        next.push({ blob, url });
      } catch (e) {
        setError(e instanceof Error ? e.message : "We couldn't use one of the pictures.");
      }
    }
    setShots((s) => [...s, ...next].slice(0, 5));
  }

  async function send() {
    if (busy || (!text.trim() && shots.length === 0)) return;
    setBusy(true);
    setError("");
    const r = await social.post(text.trim(), shots.map((s) => s.blob));
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    onDone();
  }

  return (
    <div className="space-y-3 rounded-2xl bg-raised/70 p-4">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={300}
        rows={3}
        aria-label="Your memory"
        placeholder={placeholder}
        className="w-full resize-none rounded-2xl border-2 border-line bg-surface px-4 py-3 text-base outline-none focus:border-lime"
      />
      <div className="flex flex-wrap gap-2">
        {shots.map((s, i) => (
          <div key={s.url} className="relative h-20 w-20 overflow-hidden rounded-2xl border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.url} alt={`Picture ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" onClick={() => setShots((l) => l.filter((x) => x !== s))} aria-label={`Remove picture ${i + 1}`} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-white">
              <X size={14} />
            </button>
          </div>
        ))}
        {shots.length < 5 && (
          <button type="button" onClick={() => file.current?.click()} className="grid h-20 w-20 place-items-center rounded-2xl border-2 border-dashed border-line text-muted hover:border-lime hover:text-lime" aria-label="Add pictures">
            <span className="flex flex-col items-center gap-1 text-[11px] font-bold"><Camera size={22} /> {shots.length}/5</span>
          </button>
        )}
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      </div>
      <p className="text-right text-xs text-muted">{text.length}/300</p>
      {error && <p className="text-sm font-semibold text-bad" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button onClick={send} disabled={busy || (!text.trim() && shots.length === 0)} className={cn("rounded-full bg-lime px-6 py-2.5 text-sm font-bold text-ink disabled:opacity-50")}>{busy ? "Posting…" : "Post memory"}</button>
        <button onClick={onCancel} disabled={busy} className="rounded-full border-2 border-line px-5 py-2.5 text-sm font-bold">Cancel</button>
      </div>
    </div>
  );
}
