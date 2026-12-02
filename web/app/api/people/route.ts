import { bad, json, readJson, route, str } from "@/lib/server/http";
import { peopleState, removeFriend, requestFriend, respondFriend, setFollow } from "@/lib/server/people";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// Follows and friends. GET = everything about my connections (and my friend tag).
// POST { action: "follow" | "friend" | "respond" | "remove", ... } changes one thing and returns the new picture.
export const GET = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`people:${s.user.id}`, 120, 60_000);
  return json(await peopleState(s.user.id));
});

export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`people-act:${s.user.id}`, 40, 60_000);
  const b = await readJson(req, 2_000);
  const id = b.id === undefined ? undefined : str(b.id, 1, 60) ?? undefined;
  let note: string | null = null;
  switch (b.action) {
    case "follow":
      if (!id || typeof b.on !== "boolean") throw bad();
      await setFollow(s.user.id, id, b.on);
      break;
    case "friend": {
      const tag = b.tag === undefined ? undefined : str(b.tag, 1, 40) ?? undefined;
      if (!id && !tag) throw bad("Enter a friend tag, like tendai.4821");
      const r = await requestFriend(s.user.id, { id, tag });
      note = r.status === "friends" ? "You're friends now." : "Friend request sent.";
      break;
    }
    case "respond":
      if (!id || typeof b.accept !== "boolean") throw bad();
      await respondFriend(s.user.id, id, b.accept);
      break;
    case "remove":
      if (!id) throw bad();
      await removeFriend(s.user.id, id);
      break;
    default:
      throw bad();
  }
  return json({ ...(await peopleState(s.user.id)), note });
});
