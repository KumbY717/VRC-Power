"use client";

import { useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import Avatar, { AVATAR_COUNT } from "@/components/shared/Avatar";
import SubPage from "@/components/shared/SubPage";
import { useAccount } from "@/lib/account";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { pictureToJpeg } from "@/lib/photo";

export default function ProfilePage({ onBack, onToast }: { onBack: () => void; onToast: (m: string) => void }) {
  const { profile, updateProfile } = useAccount();
  const { saveProfile, savePhoto } = useAuth();
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [usePhoto, setUsePhoto] = useState(!!profile.photo && profile.usePhoto);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null); // shows the new picture straight away, before the account refreshes
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = preview ?? profile.photo;

  async function pick(file: File | undefined) {
    if (!file || photoBusy) return;
    setError("");
    setPhotoBusy(true);
    try {
      const jpeg = await pictureToJpeg(file);
      const r = await savePhoto(jpeg);
      if (!r.ok) throw new Error(r.message);
      setPreview(URL.createObjectURL(jpeg));
      setUsePhoto(true);
      updateProfile({ usePhoto: true });
      onToast("Picture updated");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't use that picture.");
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removePhoto() {
    if (photoBusy) return;
    setError("");
    setPhotoBusy(true);
    const r = await savePhoto(null);
    setPhotoBusy(false);
    if (!r.ok) return setError(r.message);
    setPreview(null);
    onToast("Picture removed");
  }

  async function save() {
    if (busy) return;
    if (name.trim().length < 2) return setError("Enter your name.");
    setError("");
    setBusy(true);
    const r = await saveProfile({ name: name.trim() });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    updateProfile({ name: name.trim(), avatar, usePhoto });
    onToast("Profile saved");
    onBack();
  }

  const field = "mt-1.5 w-full rounded-2xl border border-line bg-surface px-4 py-3 text-base outline-none focus:border-lime";

  return (
    <SubPage title="Edit profile" onBack={onBack}>
      <div className="flex flex-col items-center gap-3 py-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={photoBusy}
          aria-label="Change profile picture"
          className="relative rounded-full disabled:opacity-60"
        >
          <Avatar id={avatar} size={104} src={usePhoto ? shown : null} />
          <span className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border-2 border-bg bg-lime text-ink shadow-card">
            <Camera size={18} />
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={photoBusy}
            className="rounded-full border border-line px-4 py-2 text-sm font-bold hover:border-lime disabled:opacity-60"
          >
            {photoBusy ? "Working…" : "Upload a photo"}
          </button>
          {shown && (
            <button
              type="button"
              onClick={removePhoto}
              disabled={photoBusy}
              className="flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm font-bold text-muted hover:text-fg disabled:opacity-60"
            >
              <Trash2 size={14} /> Remove
            </button>
          )}
        </div>
        <p className="text-xs text-muted">From your phone or computer. We shrink it to a small square.</p>
      </div>
      <div className={cn("grid gap-2", shown ? "grid-cols-7" : "grid-cols-6")} role="radiogroup" aria-label="Choose a picture">
        {shown && (
          <button
            role="radio"
            aria-checked={usePhoto}
            aria-label="My photo"
            onClick={() => setUsePhoto(true)}
            className={cn("grid place-items-center rounded-full p-1", usePhoto ? "ring-4 ring-lime" : "ring-1 ring-line")}
          >
            <Avatar id={0} size={44} src={shown} />
          </button>
        )}
        {Array.from({ length: AVATAR_COUNT }, (_, i) => (
          <button
            key={i}
            role="radio"
            aria-checked={!usePhoto && avatar === i}
            aria-label={`Avatar ${i + 1}`}
            onClick={() => {
              setAvatar(i);
              setUsePhoto(false);
            }}
            className={cn("grid place-items-center rounded-full p-1", !usePhoto && avatar === i ? "ring-4 ring-lime" : "ring-1 ring-line")}
          >
            <Avatar id={i} size={44} />
          </button>
        ))}
      </div>

      <label className="block text-sm font-semibold">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} className={field} autoComplete="name" />
        {error && <span className="mt-1 block text-sm text-bad" role="alert">{error}</span>}
      </label>
      <p className="rounded-2xl bg-raised p-4 text-sm text-muted">Your email and phone number are in Settings.</p>
      <button onClick={save} disabled={busy} className="w-full rounded-full bg-lime py-4 text-base font-bold text-ink disabled:opacity-60">
        {busy ? "Saving…" : "Save changes"}
      </button>
    </SubPage>
  );
}
