"use client";

// Ratings, comments and memory posts for one place or event, and the stories strip.

import { useCallback, useEffect, useRef, useState } from "react";
import { callApi } from "./api";
import type { SocialDto, StoryGroupDto, TargetKind } from "./appTypes";

type Result = { ok: true } | { ok: false; reason: string };

export function useSocial(kind: TargetKind, id: string, onChanged?: (s: SocialDto) => void) {
  const [data, setData] = useState<SocialDto | null>(null);
  const [error, setError] = useState("");
  const alive = useRef(true);
  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  });

  const apply = useCallback((s: SocialDto) => {
    if (!alive.current) return;
    setData(s);
    changed.current?.(s);
  }, []);

  const load = useCallback(async () => {
    const r = await callApi<SocialDto>(`/api/social?kind=${kind}&id=${encodeURIComponent(id)}`);
    if (!alive.current) return;
    if (r.ok) {
      setData(r.data);
      setError("");
    } else setError(r.message);
  }, [kind, id]);

  useEffect(() => {
    alive.current = true;
    setData(null);
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const rate = useCallback(
    async (rating: number, comment: string): Promise<Result> => {
      const r = await callApi<SocialDto>("/api/social/review", { kind, id, rating, comment });
      if (!r.ok) return { ok: false, reason: r.message };
      apply(r.data);
      return { ok: true };
    },
    [kind, id, apply]
  );

  const removeReview = useCallback(async (): Promise<Result> => {
    const r = await callApi<SocialDto>("/api/social/review/delete", { kind, id });
    if (!r.ok) return { ok: false, reason: r.message };
    apply(r.data);
    return { ok: true };
  }, [kind, id, apply]);

  const post = useCallback(
    async (text: string, photos: Blob[]): Promise<Result> => {
      const form = new FormData();
      form.set("kind", kind);
      form.set("id", id);
      form.set("text", text);
      photos.slice(0, 5).forEach((b, i) => form.set(`photo${i}`, b, `memory${i}.jpg`));
      try {
        const res = await fetch("/api/social/post", { method: "POST", body: form, credentials: "same-origin", cache: "no-store" });
        const body = (await res.json().catch(() => null)) as (SocialDto & { error?: { message?: string } }) | null;
        if (!res.ok || !body || !("posts" in body)) return { ok: false, reason: body?.error?.message ?? "Couldn't post that. Please try again." };
        apply(body);
        return { ok: true };
      } catch {
        return { ok: false, reason: "Can't reach the server. Check your connection and try again." };
      }
    },
    [kind, id, apply]
  );

  const removePost = useCallback(
    async (postId: string): Promise<Result> => {
      const r = await callApi("/api/social/post/delete", { id: postId });
      if (!r.ok) return { ok: false, reason: r.message };
      await load();
      return { ok: true };
    },
    [load]
  );

  const like = useCallback(
    async (postId: string, on: boolean): Promise<Result> => {
      setData((d) => (d ? { ...d, posts: d.posts.map((p) => (p.id === postId ? { ...p, liked: on, likes: Math.max(0, p.likes + (on === p.liked ? 0 : on ? 1 : -1)) } : p)) } : d));
      const r = await callApi("/api/social/post/like", { id: postId, on });
      if (!r.ok) {
        void load();
        return { ok: false, reason: r.message };
      }
      return { ok: true };
    },
    [load]
  );

  const report = useCallback(async (postId: string): Promise<Result> => {
    const r = await callApi("/api/social/post/report", { id: postId });
    return r.ok ? { ok: true } : { ok: false, reason: r.message };
  }, []);

  return { data, error, reload: load, rate, removeReview, post, removePost, like, report };
}

/** The places and events that have fresh memories, for the strip at the top of the tabs. */
export function useStories() {
  const [groups, setGroups] = useState<StoryGroupDto[]>([]);
  const load = useCallback(async () => {
    const r = await callApi<{ groups: StoryGroupDto[] }>("/api/social/stories");
    if (r.ok) setGroups(r.data.groups);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { groups, reload: load };
}

export const photoUrl = (postId: string, i: number) => `/api/social/photo?post=${encodeURIComponent(postId)}&i=${i}`;
