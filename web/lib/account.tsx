"use client";

// Profile, saved payment methods and settings. Persisted in this browser only (localStorage).
// Replaced by server-side account data when the backend exists.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { USER } from "./mock";
import "@/styles/deep.css";
import "@/styles/vrc.css";
import "@/styles/glass.css";
import { applyGlassClarity, clampClear, ensureRefractFilter, GLASS_CLEAR_DEFAULT, refractSupported, startGlassFx } from "./glass";

export type Theme = "dark" | "light";
/** Joy = the playful olive look. Deep = the sleek dark-gradient look. VRC = the logo's navy and gold, with a metallic feel. Glass = frosted see-through surfaces (blur only, no physics). Colours and shading only. */
export type Style = "joy" | "deep" | "vrc" | "glass";
export type TextSize = "normal" | "large";
export type Lang = "en" | "sn" | "nd";
export type MethodType = "ecocash" | "innbucks";
export type Method = { id: string; type: MethodType; number: string };
/** `photo` is the Google profile photo (if they signed in with Google); `usePhoto` is whether to show it instead of a cartoon avatar. */
export type Profile = { name: string; phone: string; email: string; avatar: number; photo: string; usePhoto: boolean };
/** The picture to show for this person: their Google photo unless they chose a cartoon avatar, else null. */
export const profilePhoto = (p: Profile): string | null => (p.photo && p.usePhoto ? p.photo : null);
export type Notify = { reminders: boolean; receipts: boolean; promos: boolean; lowBalance: boolean };

type Data = {
  /** 2 = Deep light is the default look. Settings saved before that (no number) move to it once. */
  prefsVersion: number;
  style: Style;
  theme: Theme;
  contrast: boolean;
  /** Joy, Deep and VRC: draw the thin outline around cards and buttons (off = clean, borderless). */
  borders: boolean;
  /** Soft shapes behind the screens. On unless the person (or their phone's data saver) turns it off. */
  graphics: boolean;
  /** Save data: no picture preloading and no background art, so the app uses less of a small data bundle. */
  saveData: boolean;
  /** Calm the app down: animations and slides are nearly instant. */
  reduceMotion: boolean;
  /** Show the VRC Credits amount next to the dollar balance (they are always equal: 1 credit = $1). */
  showCredits: boolean;
  /** The amount the top-up screen starts on, in dollars. */
  topUpDefault: number;
  /** false until the person has picked a look in the first-login screen (or had settings from before it existed). */
  themePicked: boolean;
  textSize: TextSize;
  /** Glass only: 0 = most frosted, 100 = most see-through. */
  glassClear: number;
  /** Glass only, "nerd corner": pointer glow, reflections and a click ripple. */
  glassFx: boolean;
  /** Glass only, "nerd corner": light refraction at the edges (Chrome and Edge). */
  glassRefract: boolean;
  lang: Lang;
  notify: Notify;
  profile: Profile;
  methods: Method[];
  defaultMethodId: string | null;
};

const DEFAULT: Data = {
  prefsVersion: 2,
  style: "deep",
  theme: "light",
  contrast: false,
  borders: false,
  graphics: true,
  saveData: false,
  reduceMotion: false,
  showCredits: true,
  topUpDefault: 15,
  themePicked: false,
  textSize: "normal",
  glassClear: GLASS_CLEAR_DEFAULT,
  glassFx: false,
  glassRefract: false,
  lang: "en",
  notify: { reminders: true, receipts: true, promos: false, lowBalance: true },
  profile: { name: USER.name, phone: USER.phone, email: "", avatar: 0, photo: "", usePhoto: true },
  methods: [{ id: "m1", type: "ecocash", number: "0771234567" }],
  defaultMethodId: "m1",
};

const KEY = "vrc-account-v1";

function merge(raw: unknown): Data {
  if (!raw || typeof raw !== "object") return DEFAULT;
  const r = raw as Partial<Data>;
  const methods = Array.isArray(r.methods)
    ? r.methods.filter(
        (m): m is Method =>
          !!m && typeof m.id === "string" && (m.type === "ecocash" || m.type === "innbucks") && typeof m.number === "string"
      )
    : DEFAULT.methods;
  // settings from before version 2 get the new default look once; after that the person's own choice is kept
  const current = typeof r.prefsVersion === "number" && r.prefsVersion >= 2;
  return {
    prefsVersion: 2,
    style: current ? (r.style === "joy" ? "joy" : r.style === "vrc" ? "vrc" : r.style === "glass" ? "glass" : "deep") : "deep",
    theme: current ? (r.theme === "dark" ? "dark" : "light") : "light",
    contrast: !!r.contrast,
    borders: !!r.borders,
    graphics: r.graphics !== false,
    saveData: !!r.saveData,
    reduceMotion: !!r.reduceMotion,
    showCredits: r.showCredits !== false,
    topUpDefault: [5, 10, 15, 20, 50].includes(Number(r.topUpDefault)) ? Number(r.topUpDefault) : 15,
    // settings saved before this screen existed count as already chosen
    themePicked: typeof r.themePicked === "boolean" ? r.themePicked : current,
    textSize: r.textSize === "large" ? "large" : "normal",
    glassClear: clampClear(r.glassClear),
    glassFx: !!r.glassFx,
    glassRefract: !!r.glassRefract,
    lang: r.lang === "sn" || r.lang === "nd" ? r.lang : "en",
    notify: { ...DEFAULT.notify, ...(r.notify ?? {}) },
    profile: { ...DEFAULT.profile, ...(r.profile ?? {}) },
    methods,
    defaultMethodId: methods.some((m) => m.id === r.defaultMethodId) ? (r.defaultMethodId ?? null) : (methods[0]?.id ?? null),
  };
}

type Ctx = Data & {
  /** this browser's saved settings have been read (before that, the values are just the defaults) */
  ready: boolean;
  set: (patch: Partial<Pick<Data, "style" | "theme" | "contrast" | "borders" | "graphics" | "saveData" | "reduceMotion" | "showCredits" | "topUpDefault" | "themePicked" | "textSize" | "lang" | "glassClear" | "glassFx" | "glassRefract">>) => void;
  setNotify: (key: keyof Notify, value: boolean) => void;
  updateProfile: (p: Partial<Profile>) => void;
  addMethod: (type: MethodType, number: string) => Method;
  removeMethod: (id: string) => void;
  setDefaultMethod: (id: string) => void;
};

const AccountContext = createContext<Ctx | null>(null);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(DEFAULT);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setData(merge(JSON.parse(raw)));
    } catch {
      /* ignore broken or blocked storage */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  }, [data, loaded]);

  // apply visual settings to the page
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = data.theme;
    el.dataset.style = data.style;
    if (data.contrast) el.dataset.contrast = "high";
    else delete el.dataset.contrast;
    if (data.borders) el.dataset.borders = "on";
    else delete el.dataset.borders;
    if (data.reduceMotion) el.dataset.motion = "reduced";
    else delete el.dataset.motion;
    el.style.fontSize = data.textSize === "large" ? "18.5px" : "";
  }, [data.style, data.theme, data.contrast, data.borders, data.textSize, data.reduceMotion]);

  // Glass only: the clarity slider, and the opt-in effects. Nothing here runs for Joy, Deep or VRC.
  const glass = data.style === "glass";
  useEffect(() => {
    const el = document.documentElement;
    applyGlassClarity(el, glass && !data.contrast, data.glassClear);
    if (glass && data.glassFx) el.dataset.glassFx = "on";
    else delete el.dataset.glassFx;
    const refract = glass && data.glassRefract && refractSupported();
    if (refract) {
      ensureRefractFilter();
      el.dataset.glassRefract = "on";
    } else delete el.dataset.glassRefract;
  }, [glass, data.contrast, data.glassClear, data.glassFx, data.glassRefract]);
  useEffect(() => (glass && data.glassFx ? startGlassFx() : undefined), [glass, data.glassFx]);

  const set = useCallback((patch: Parameters<Ctx["set"]>[0]) => setData((d) => ({ ...d, ...patch })), []);
  const setNotify = useCallback(
    (key: keyof Notify, value: boolean) => setData((d) => ({ ...d, notify: { ...d.notify, [key]: value } })),
    []
  );
  const updateProfile = useCallback(
    (p: Partial<Profile>) => setData((d) => ({ ...d, profile: { ...d.profile, ...p } })),
    []
  );
  const addMethod = useCallback((type: MethodType, number: string): Method => {
    const m: Method = { id: `m${Date.now().toString(36)}`, type, number: number.replace(/[\s-]/g, "") };
    setData((d) => ({ ...d, methods: [...d.methods, m], defaultMethodId: d.defaultMethodId ?? m.id }));
    return m;
  }, []);
  const removeMethod = useCallback(
    (id: string) =>
      setData((d) => {
        const methods = d.methods.filter((m) => m.id !== id);
        return {
          ...d,
          methods,
          defaultMethodId: d.defaultMethodId === id ? (methods[0]?.id ?? null) : d.defaultMethodId,
        };
      }),
    []
  );
  const setDefaultMethod = useCallback((id: string) => setData((d) => ({ ...d, defaultMethodId: id })), []);

  const value = useMemo<Ctx>(
    () => ({ ...data, ready: loaded, set, setNotify, updateProfile, addMethod, removeMethod, setDefaultMethod }),
    [data, loaded, set, setNotify, updateProfile, addMethod, removeMethod, setDefaultMethod]
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside <AccountProvider>");
  return ctx;
}
