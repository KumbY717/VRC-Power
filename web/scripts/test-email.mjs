// Sends one test email using the settings in web/.env and prints exactly what the email service answered
// (the key itself is never printed). Run from the web folder:
//
//   node scripts/test-email.mjs you@example.com
//
import { existsSync, readFileSync } from "node:fs";

const to = process.argv[2];
if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
  console.error("Usage: node scripts/test-email.mjs you@example.com");
  process.exit(1);
}
const env = {};
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, "$1").replace(/\s+#.*$/, "");
  }
}
const mode0 = (env.EMAIL_MODE || "console").toLowerCase();
let mode = mode0;
if (!["brevo", "resend", "console"].includes(mode0)) mode = env.BREVO_API_KEY ? "brevo" : env.RESEND_API_KEY ? "resend" : "console";
if (mode !== mode0) console.log(`Note: EMAIL_MODE="${mode0}" isn't valid. The app now treats it as "${mode}", but please set EMAIL_MODE="${mode}" in .env.`);
if (mode === "console") {
  console.error('EMAIL_MODE is "console": nothing is sent, codes just appear on screen. Set EMAIL_MODE="brevo" in .env.');
  process.exit(1);
}
const from = env.EMAIL_FROM;
if (!from) {
  console.error("EMAIL_FROM is not set in .env.");
  process.exit(1);
}
const m = /^\s*(?:"?([^"<]*)"?\s*)?<([^<>\s]+)>\s*$/.exec(from);
const sender = m ? { name: (m[1] ?? "").trim() || "VRC Power", email: m[2] } : { name: "VRC Power", email: from.trim() };
const subject = "VRC Power email test";
const text = "If you can read this, VRC Power can send sign-up codes by email.";

let res;
if (mode === "brevo") {
  const key = env.BREVO_API_KEY || "";
  if (!key) { console.error("BREVO_API_KEY is not set in .env."); process.exit(1); }
  if (key.startsWith("xsmtpsib-")) console.log("Heads up: this key starts with xsmtpsib-, which is an SMTP key. The email API needs an API key (xkeysib-...).");
  res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text, htmlContent: `<p>${text}</p>` }),
  });
} else {
  const key = env.RESEND_API_KEY || "";
  if (!key) { console.error("RESEND_API_KEY is not set in .env."); process.exit(1); }
  res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
}
const body = await res.text();
console.log(`${mode} answered ${res.status}: ${body.slice(0, 300)}`);
if (res.ok) console.log(`Sent from ${sender.email}. Check the inbox (and spam) of ${to}.`);
else if (res.status === 401) console.log("The service did not accept the key. Make a new API key and put it in BREVO_API_KEY.");
else if (/sender/i.test(body)) console.log(`Brevo doesn't accept ${sender.email} as a sender yet. In Brevo go to Senders, domains & dedicated IPs > Senders and verify it.`);
process.exit(res.ok ? 0 : 1);
