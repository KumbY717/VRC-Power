// Sending email: sign-up codes, password-reset codes and security notices. (Replaces the SMS code, which costs money per message.)
//
// EMAIL_MODE picks how mail leaves the server:
//   console  development only: the message is printed in the server terminal and the code is shown on screen
//   brevo    Brevo (brevo.com) transactional API. Free plan sends 300 emails a day; you verify one sender address, no domain needed.
//   resend   Resend (resend.com) API. Needs a domain you own, verified in their dashboard.
// Both providers are called with plain fetch, so no extra packages are needed.
//   EMAIL_FROM        "VRC Power <no-reply@yourdomain.com>"  (for Brevo: the sender address you verified)
//   BREVO_API_KEY / RESEND_API_KEY   the key for the provider you picked. Keep it private.
// In production a missing or wrong setting makes sending fail loudly; codes are never printed.
import { ApiError } from "./http";

type Mode = "console" | "brevo" | "resend";

let warned = false;
function mode(): Mode {
  // SMS_MODE is read as a fallback so an older .env keeps working (it only ever meant "console" in development)
  const m = (process.env.EMAIL_MODE ?? process.env.SMS_MODE ?? "console").trim().toLowerCase();
  if (m === "brevo" || m === "resend" || m === "console") return m;
  // "live", "on", "real"... all mean "send real email": use whichever provider has a key
  if (["live", "on", "real", "send", "prod", "production", "true", "1"].includes(m)) {
    if (process.env.BREVO_API_KEY) return "brevo";
    if (process.env.RESEND_API_KEY) return "resend";
  }
  if (!warned) {
    warned = true;
    console.warn(`[email] EMAIL_MODE="${m}" isn't one of console, brevo or resend, so codes are NOT being emailed. Set EMAIL_MODE="brevo".`);
  }
  return "console";
}

/** True only in development: the code is shown in the terminal and on screen so you can test without a mailbox. */
export const emailConsoleMode = () => mode() === "console" && process.env.NODE_ENV !== "production";

export type Mail = { to: string; subject: string; text: string; html: string };

const unavailable = (why: string) => {
  console.error("[email] not sent:", why);
  // while developing, say why on screen too (never in production, where the reason stays in the server log)
  const note = process.env.NODE_ENV !== "production" ? ` (developer note: ${why.slice(0, 220)})` : "";
  return new ApiError(503, "email_unavailable", `We couldn't send the email right now. Please try again in a minute.${note}`);
};

/** "VRC Power <no-reply@x.com>" -> { name, email } */
function parseFrom(from: string): { name: string; email: string } {
  const m = /^\s*(?:"?([^"<]*)"?\s*)?<([^<>\s]+)>\s*$/.exec(from);
  return m ? { name: (m[1] ?? "").trim() || "VRC Power", email: m[2] } : { name: "VRC Power", email: from.trim() };
}

export async function sendEmail(mail: Mail): Promise<void> {
  const m = mode();
  if (m === "console") {
    if (process.env.NODE_ENV === "production") throw unavailable("EMAIL_MODE=console is not allowed in production");
    console.log(`\n[email to ${mail.to}] ${mail.subject}\n${mail.text}\n`);
    return;
  }
  const from = process.env.EMAIL_FROM ?? "";
  if (!from) throw unavailable("EMAIL_FROM is not set");

  let res: Response;
  try {
    if (m === "brevo") {
      const key = process.env.BREVO_API_KEY ?? "";
      if (!key) throw unavailable("BREVO_API_KEY is not set");
      res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sender: parseFrom(from), to: [{ email: mail.to }], subject: mail.subject, textContent: mail.text, htmlContent: mail.html }),
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
    } else {
      const key = process.env.RESEND_API_KEY ?? "";
      if (!key) throw unavailable("RESEND_API_KEY is not set");
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw unavailable(`could not reach ${m}: ${(e as Error).message}`);
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200);
    // Brevo shows two kinds of key on the same page: SMTP keys (xsmtpsib-...) and API keys (xkeysib-...). This code uses the API.
    const hint =
      m === "brevo" && res.status === 401 && (process.env.BREVO_API_KEY ?? "").startsWith("xsmtpsib-")
        ? " | BREVO_API_KEY looks like an SMTP key (xsmtpsib-). Make an API key instead: Brevo > SMTP & API > API Keys > Generate a new API key (starts xkeysib-)."
        : m === "brevo" && res.status === 401
          ? " | Brevo didn't accept the key. Check BREVO_API_KEY."
          : "";
    throw unavailable(`${m} answered ${res.status}: ${body}${hint}`);
  }
}

/* ------------------------------------------------------------------ the messages */

function frame(heading: string, bodyHtml: string, footer: string): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#eef3f5;font-family:Arial,Helvetica,sans-serif;color:#08130f">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;border:1px solid #cfdbe0">
<p style="margin:0 0 4px;font-size:14px;font-weight:bold;color:#05703f">VRC Power</p>
<h1 style="margin:0 0 16px;font-size:20px">${heading}</h1>
${bodyHtml}
<p style="margin:20px 0 0;font-size:12px;color:#44575a">${footer}</p>
</div></body></html>`;
}

const codeBox = (code: string) =>
  `<p style="margin:16px 0;padding:14px;text-align:center;font-size:32px;letter-spacing:8px;font-weight:bold;background:#eef3f5;border-radius:12px">${code}</p>`;

/** The 6-digit code email. `kind` decides the wording. `code` must be digits only (it is placed into HTML). */
export function codeMail(to: string, kind: "signup" | "reset" | "google", code: string): Mail {
  if (!/^\d{6}$/.test(code)) throw new Error("code must be 6 digits");
  const W = {
    signup: {
      subject: "sign-up code",
      heading: "Confirm your email",
      intro: "Use this code to finish creating your VRC Power account:",
      foot: "The code expires in 10 minutes. Never share it with anyone. If you didn't start this, ignore this email.",
    },
    reset: {
      subject: "password reset code",
      heading: "Reset your password",
      intro: "Use this code to reset your VRC Power password:",
      foot: "The code expires in 10 minutes. Never share it with anyone. If you didn't ask for this, ignore this email; your password hasn't changed.",
    },
    google: {
      subject: "sign-in code",
      heading: "Confirm it's you",
      intro: "Use this code to finish signing in to VRC Power with Google:",
      foot: "The code expires in 10 minutes. Never share it with anyone. If you didn't try to sign in, ignore this email; no one can get in without this code.",
    },
  }[kind];
  return {
    to,
    subject: `${code} is your VRC Power ${W.subject}`,
    text: `${W.intro}\n\n${code}\n\n${W.foot}\n\nVRC Power`,
    html: frame(W.heading, `<p style="margin:0">${W.intro}</p>${codeBox(code)}`, W.foot),
  };
}

/** Sent instead of a code when someone starts sign-up with an address that already has an account. */
export function existingAccountMail(to: string): Mail {
  const text = "Someone started creating a VRC Power account with this email address, but it already has one. Log in, or use \"Forgot password?\" on the login screen if you can't remember the password.\n\nIf this wasn't you, you can ignore this email.";
  return { to, subject: "You already have a VRC Power account", text: `${text}\n\nVRC Power`, html: frame("You already have an account", `<p style="margin:0">${text.split("\n\n")[0]}</p>`, "If this wasn't you, you can ignore this email.") };
}

export function passwordChangedMail(to: string): Mail {
  const text = "The password on your VRC Power account was just changed and every device was signed out. If this wasn't you, contact VRC Power support straight away.";
  return { to, subject: "Your VRC Power password was changed", text: `${text}\n\nVRC Power`, html: frame("Password changed", `<p style="margin:0">${text}</p>`, "You are receiving this because of a security change on your account.") };
}
