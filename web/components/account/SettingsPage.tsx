"use client";

import { FEATURES } from "@/lib/features";
import { useEffect, useState } from "react";
import SubPage from "@/components/shared/SubPage";
import Tabs from "@/components/shared/Tabs";
import Toggle from "@/components/shared/Toggle";
import { Lang, Style, TextSize, Theme, useAccount } from "@/lib/account";
import { useAuth } from "@/lib/auth";
import { refractSupported } from "@/lib/glass";
import { cn } from "@/lib/cn";
import { RULES, money } from "@/lib/mock";
import { isZwMobile, passwordScore } from "@/lib/validate";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl border border-line bg-surface p-4">
      <h3 className="font-heading text-lg font-bold">{title}</h3>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid gap-1 rounded-full bg-raised p-1 text-sm font-bold"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn("rounded-full py-2.5", value === o.id ? "bg-lime text-ink" : "text-muted")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="leading-tight">
        <p className="font-semibold">{label}</p>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

type Tab = "appearance" | "wallet" | "contact" | "notifications" | "security" | "about";
const TABS: { id: Tab; label: string }[] = [
  { id: "appearance", label: "Appearance" },
  { id: "wallet", label: "Wallet" },
  { id: "contact", label: "Contact" },
  { id: "notifications", label: "Notifications" },
  { id: "security", label: "Security" },
  { id: "about", label: "About" },
];

const METER = ["bg-line", "bg-bad", "bg-warn", "bg-sun", "bg-lime"];
const METER_LABEL = ["", "Weak", "Okay", "Good", "Strong"];

export default function SettingsPage({ onBack, onToast }: { onBack: () => void; onToast: (m: string) => void }) {
  const a = useAccount();
  const [canRefract, setCanRefract] = useState(false);
  useEffect(() => setCanRefract(refractSupported()), []);
  const { session, saveProfile } = useAuth();
  const [tab, setTab] = useState<Tab>("appearance");
  const [phone, setPhone] = useState(session?.phone ?? "");
  const [phoneMsg, setPhoneMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [pwError, setPwError] = useState("");
  const [del, setDel] = useState(false);
  const [delText, setDelText] = useState("");
  const score = passwordScore(pw);

  function changePassword() {
    if (!cur) return setPwError("Enter your current password.");
    if (pw.length < 8) return setPwError("Use at least 8 characters.");
    if (pw === cur) return setPwError("Choose a password different from the current one.");
    if (pw !== pw2) return setPwError("The new passwords don't match.");
    setPwError("");
    setCur("");
    setPw("");
    setPw2("");
    onToast("Password updated (demo)");
  }

  async function savePhone() {
    if (phoneBusy) return;
    const p = phone.trim();
    if (p && !isZwMobile(p)) return setPhoneMsg({ ok: false, text: "Enter a Zimbabwe mobile number, e.g. 077 123 4567." });
    setPhoneBusy(true);
    const r = await saveProfile({ phone: p });
    setPhoneBusy(false);
    if (!r.ok) return setPhoneMsg({ ok: false, text: r.message });
    a.updateProfile({ phone: p });
    setPhoneMsg({ ok: true, text: p ? "Phone number saved." : "Phone number removed." });
    onToast(p ? "Phone number saved" : "Phone number removed");
  }

  const field = "w-full rounded-2xl border border-line bg-raised px-4 py-3 text-base outline-none focus:border-lime";

  return (
    <SubPage title="Settings" onBack={onBack}>
      <Tabs<Tab> tabs={session?.role === "customer" ? TABS.filter((t) => FEATURES.payments || t.id !== "wallet") : TABS.filter((t) => t.id !== "contact" && t.id !== "wallet").filter((t) => FEATURES.payments || t.id !== "wallet")} value={tab} onChange={setTab} label="Settings sections" idPrefix="settings" />
      <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-${tab}`} key={tab} className="list-in space-y-4">
      {tab === "appearance" && (<>
      <Card title="Appearance">
        <div>
          <p className="mb-2 font-semibold">Style</p>
          <Segmented<Style>
            label="Style"
            value={a.style}
            onChange={(v) => a.set({ style: v })}
            options={[{ id: "joy", label: "Joy" }, { id: "deep", label: "Deep" }, { id: "vrc", label: "VRC" }, { id: "glass", label: "Glass" }]}
          />
          <p className="mt-2 text-sm text-muted">
            {a.style === "deep"
              ? "Deep: sleek, with soft gradients and an emerald glow."
              : a.style === "vrc"
                ? "VRC: the logo's navy and gold, with a polished-metal finish."
                : a.style === "glass"
                  ? "Glass: frosted, see-through surfaces with bright edges and a pale sky accent."
                  : "Joy: playful olive and lime."}
          </p>
        </div>
        {a.style === "glass" && (
          <div className="space-y-3">
            <label className="block">
              <span className="flex items-baseline justify-between font-semibold">
                <span>Glass clarity</span>
                <span className="text-sm font-normal text-muted">{a.glassClear}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={a.glassClear}
                onChange={(e) => a.set({ glassClear: Number(e.target.value) })}
                aria-valuetext={`${a.glassClear} percent clear`}
                className="mt-2 w-full"
                style={{ accentColor: "var(--lime-text)" }}
              />
              <span className="flex justify-between text-xs text-muted">
                <span>Frosted</span>
                <span>Clear</span>
              </span>
            </label>
            {a.contrast && (
              <p className="text-sm text-muted">High contrast keeps glass nearly solid so text stays easy to read. Turn it off to see this slider work.</p>
            )}
            <details className="rounded-2xl bg-raised/60 p-3">
              <summary className="cursor-pointer font-semibold">Nerd corner 🤓</summary>
              <div className="mt-3 space-y-3">
                <Row label="Reflections and ripples" hint="A faint glow and light streak follow your pointer over glass, and a ring spreads where you click or tap.">
                  <Toggle checked={a.glassFx} onChange={(v) => a.set({ glassFx: v })} label="Reflections and ripples" />
                </Row>
                <Row
                  label="Light refraction"
                  hint={canRefract ? "Glass bends what is behind its edges, like thick glass. Heavier on older phones." : "Needs Chrome or Edge. Your browser can't do this one yet."}
                >
                  {canRefract ? (
                    <Toggle checked={a.glassRefract} onChange={(v) => a.set({ glassRefract: v })} label="Light refraction" />
                  ) : (
                    <span className="shrink-0 text-sm font-semibold text-muted">Not available</span>
                  )}
                </Row>
                <p className="text-xs text-muted">Both are off by default to keep the app quick. They use a little more battery while on.</p>
              </div>
            </details>
          </div>
        )}
        <div>
          <p className="mb-2 font-semibold">Theme</p>
          <Segmented<Theme>
            label="Theme"
            value={a.theme}
            onChange={(v) => a.set({ theme: v })}
            options={[{ id: "dark", label: "Dark" }, { id: "light", label: "Light" }]}
          />
        </div>
        {a.style !== "glass" && (
          <Row label="Show borders" hint="Thin outlines around cards and buttons. Off keeps things clean.">
            <Toggle checked={a.borders || a.contrast} onChange={(v) => a.set({ borders: v })} label="Show borders" />
          </Row>
        )}
        <Row label="High contrast" hint="Stronger borders and brighter text">
          <Toggle checked={a.contrast} onChange={(v) => a.set({ contrast: v })} label="High contrast" />
        </Row>
        <div>
          <p className="mb-2 font-semibold">Text size</p>
          <Segmented<TextSize>
            label="Text size"
            value={a.textSize}
            onChange={(v) => a.set({ textSize: v })}
            options={[{ id: "normal", label: "Normal" }, { id: "large", label: "Large" }]}
          />
        </div>
      </Card>

      <Card title="Speed and data">
        <Row label="Background graphics" hint="Soft shapes behind the screens for a bit of depth. Turn off to save battery on an older phone.">
          <Toggle checked={a.graphics && !a.saveData} onChange={(v) => a.set({ graphics: v })} label="Background graphics" />
        </Row>
        <Row label="Save data" hint="Skips background pictures and doesn't load pictures ahead of time, so the app uses less of your data bundle.">
          <Toggle checked={a.saveData} onChange={(v) => a.set({ saveData: v })} label="Save data" />
        </Row>
        <Row label="Reduce animations" hint="Slides and fades happen at once. Easier on an older phone, and on the eyes.">
          <Toggle checked={a.reduceMotion} onChange={(v) => a.set({ reduceMotion: v })} label="Reduce animations" />
        </Row>
      </Card>

      <Card title="Language">
        <Segmented<Lang>
          label="Language"
          value={a.lang}
          onChange={(v) => a.set({ lang: v })}
          options={[{ id: "en", label: "English" }, { id: "sn", label: "Shona" }, { id: "nd", label: "Ndebele" }]}
        />
        {a.lang !== "en" && <p className="text-sm text-muted">Shona and Ndebele translations are coming soon. Your choice is saved.</p>}
      </Card>

      <button
        onClick={() => {
          a.set({ style: "deep", theme: "light", contrast: false, borders: false, graphics: true, saveData: false, reduceMotion: false, textSize: "normal", glassFx: false, glassRefract: false });
          onToast("Appearance reset");
        }}
        className="w-full rounded-full border border-line bg-surface py-3.5 font-bold"
      >
        Reset appearance to default
      </button>
      </>)}

      {tab === "wallet" && (<>
      <Card title="How your balance is shown">
        <Row label="Show VRC Credits too" hint={`Your balance always leads in dollars. This adds the credits amount next to it ($1 is 1 VRC Credit).`}>
          <Toggle checked={a.showCredits} onChange={(v) => a.set({ showCredits: v })} label="Show VRC Credits next to dollars" />
        </Row>
      </Card>

      <Card title="Top-ups">
        <div>
          <p className="mb-2 font-semibold">Start the top-up screen on</p>
          <Segmented<string>
            label="Default top-up amount"
            value={String(a.topUpDefault)}
            onChange={(v) => a.set({ topUpDefault: Number(v) })}
            options={[5, 10, 15, 20, 50].map((n) => ({ id: String(n), label: `$${n}` }))}
          />
          <p className="mt-2 text-sm text-muted">You can still change the amount each time. You need {money(RULES.minBalance)} in your wallet to rent.</p>
        </div>
      </Card>

      <Card title="The rules, in short">
        <ul className="space-y-2 text-sm text-muted">
          <li><span className="font-bold text-fg">{money(RULES.ratePerHour)} per hour</span> while a power bank is out.</li>
          <li><span className="font-bold text-fg">{money(RULES.minBalance)} minimum</span> in your wallet to start a rental.</li>
          <li>If it&apos;s not back after <span className="font-bold text-fg">{RULES.overdueHours} hours</span>, it becomes a purchase and <span className="font-bold text-fg">{money(RULES.outrightPrice)}</span> is used.</li>
          <li>Money you paid in and didn&apos;t use can be refunded to where it came from. Promo balance can&apos;t.</li>
        </ul>
      </Card>
      </>)}

      {tab === "contact" && (
      <Card title="Contact details">
        <div>
          <p className="font-semibold">Email</p>
          <p className="text-sm text-muted">{session?.email ?? "No email on this account"}</p>
          <p className="mt-0.5 text-xs text-muted">This is what you log in with, and where we send codes.</p>
        </div>
        <label className="block">
          <span className="font-semibold">
            Phone number <span className="font-normal text-muted">(optional)</span>
          </span>
          <input
            value={phone}
            onChange={(e) => { setPhone(e.target.value); setPhoneMsg(null); }}
            inputMode="tel"
            autoComplete="tel"
            placeholder="077 123 4567"
            className={cn(field, "mt-1.5")}
          />
        </label>
        <p className="text-xs text-muted">Helps agents find your account and lets us reach you about a rental. We don&apos;t text codes to it.</p>
        {phoneMsg && <p className={cn("text-sm font-semibold", phoneMsg.ok ? "text-lime" : "text-bad")} role={phoneMsg.ok ? "status" : "alert"}>{phoneMsg.text}</p>}
        <button onClick={savePhone} disabled={phoneBusy || phone.trim() === (session?.phone ?? "")} className="w-full rounded-full bg-lime py-3.5 font-bold text-ink disabled:bg-raised disabled:text-muted">
          {phoneBusy ? "Saving…" : "Save phone number"}
        </button>
      </Card>
      )}

      {tab === "notifications" && (
      <Card title="Notifications">
        <Row label="Rental reminders" hint="Before your 24 hours run out">
          <Toggle checked={a.notify.reminders} onChange={(v) => a.setNotify("reminders", v)} label="Rental reminders" />
        </Row>
        <Row label="Low balance" hint={`When your wallet drops under ${money(RULES.minBalance)}, the amount you need to rent`}>
          <Toggle checked={a.notify.lowBalance} onChange={(v) => a.setNotify("lowBalance", v)} label="Low balance alerts" />
        </Row>
        <Row label="Receipts" hint="After every rental or top-up">
          <Toggle checked={a.notify.receipts} onChange={(v) => a.setNotify("receipts", v)} label="Receipts" />
        </Row>
        <Row label="Offers and news">
          <Toggle checked={a.notify.promos} onChange={(v) => a.setNotify("promos", v)} label="Offers and news" />
        </Row>
      </Card>
      )}

      {tab === "security" && (<>
      <Card title="Change password">
        <input type="password" value={cur} onChange={(e) => setCur(e.target.value)} placeholder="Current password" autoComplete="current-password" aria-label="Current password" className={field} />
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" autoComplete="new-password" aria-label="New password" className={field} />
        <div aria-hidden="true">
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={cn("h-2 flex-1 rounded-full", i <= score ? METER[score] : "bg-raised")} />
            ))}
          </div>
        </div>
        {score > 0 && <p className="text-sm text-muted">Strength: {METER_LABEL[score]}</p>}
        <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Repeat new password" autoComplete="new-password" aria-label="Repeat new password" className={field} />
        {pwError && <p className="text-sm font-semibold text-bad" role="alert">{pwError}</p>}
        <button onClick={changePassword} className="w-full rounded-full bg-lime py-3.5 font-bold text-ink">
          Update password
        </button>
      </Card>

      <section className="space-y-3 rounded-3xl border-2 border-bad p-4">
        <h3 className="font-heading text-lg font-bold text-bad">Danger zone</h3>
        <p className="text-sm text-muted">
          Deleting your account removes your profile. Unused cash top-ups can be refunded to the account they came from. Promo credits can&apos;t.
        </p>
        {!del ? (
          <button onClick={() => setDel(true)} className="w-full rounded-full border-2 border-bad py-3 font-bold text-bad">
            Delete account
          </button>
        ) : (
          <div className="space-y-2">
            <input value={delText} onChange={(e) => setDelText(e.target.value)} placeholder='Type DELETE to confirm' aria-label="Type DELETE to confirm" className={field} />
            <div className="flex gap-2">
              <button onClick={() => { setDel(false); setDelText(""); }} className="flex-1 rounded-full border border-line py-3 font-bold">Cancel</button>
              <button
                disabled={delText !== "DELETE"}
                onClick={() => { setDel(false); setDelText(""); onToast("Demo only: nothing was deleted"); }}
                className="flex-1 rounded-full bg-bad py-3 font-bold text-ink disabled:opacity-40"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </section>
      </>)}

      {tab === "about" && (
      <Card title="About">
        <Row label="Terms of service"><button onClick={() => onToast("Terms page coming soon")} className="text-sm font-bold text-lime">View</button></Row>
        <Row label="Privacy policy"><button onClick={() => onToast("Privacy page coming soon")} className="text-sm font-bold text-lime">View</button></Row>
        <Row label="Version"><span className="text-sm text-muted">0.3 demo</span></Row>
      </Card>
      )}
      </div>
    </SubPage>
  );
}
