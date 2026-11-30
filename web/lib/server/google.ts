// "Continue with Google" (OpenID Connect, authorization-code flow with PKCE). The secret never leaves the server.
import { createHash } from "node:crypto";
import { randomToken } from "./crypto";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_COOKIE = "vrc_goauth";
const PROD = process.env.NODE_ENV === "production";

export const googleClientId = () => process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
const googleSecret = () => process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
export const googleConfigured = () => !!googleClientId() && !!googleSecret();

/** Where Google sends the person back to. Must match an "Authorized redirect URI" in the Google Cloud console exactly. */
export function redirectUri(req: Request): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  const app = process.env.APP_URL?.trim();
  if (app && /^https?:\/\/[^\s]+$/.test(app) && !app.includes("your-public-address")) return `${app.replace(/\/+$/, "")}/api/auth/google/callback`;
  return `${new URL(req.url).origin}/api/auth/google/callback`;
}

/** The short-lived cookie that ties the person's browser to the sign-in they started (state + PKCE verifier + nonce). */
export function startCookie(value: string): string {
  return `${GOOGLE_COOKIE}=${value}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=600${PROD ? "; Secure" : ""}`;
}
export const clearStartCookie = () => `${GOOGLE_COOKIE}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0${PROD ? "; Secure" : ""}`;

export function newAttempt(req: Request) {
  const state = randomToken(24);
  const verifier = randomToken(32);
  const nonce = randomToken(16);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: googleClientId(),
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), cookie: `${state}.${verifier}.${nonce}` };
}

export type GoogleProfile = { sub: string; email: string; name: string; picture: string | null };

/** Trades the one-time code for the person's Google identity. Returns null if anything doesn't check out. */
export async function exchangeCode(req: Request, code: string, verifier: string, nonce: string): Promise<GoogleProfile | null> {
  let res: Response;
  try {
    res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: googleClientId(),
        client_secret: googleSecret(),
        redirect_uri: redirectUri(req),
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return null;
  }
  if (!res.ok) {
    console.error("[google] token exchange refused", res.status);
    return null;
  }
  const tokens = (await res.json().catch(() => null)) as { id_token?: string } | null;
  const parts = tokens?.id_token?.split(".");
  if (!parts || parts.length !== 3) return null;

  // The id_token came straight from Google over TLS in answer to our own request, so (per OpenID Connect Core 3.1.3.7)
  // checking its claims is enough; no separate signature check is needed.
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const iss = c.iss === "https://accounts.google.com" || c.iss === "accounts.google.com";
  const aud = c.aud === googleClientId();
  const fresh = typeof c.exp === "number" && c.exp * 1000 > Date.now();
  const nonceOk = c.nonce === nonce;
  const verified = c.email_verified === true || c.email_verified === "true";
  if (!iss || !aud || !fresh || !nonceOk || !verified) return null;
  if (typeof c.sub !== "string" || !c.sub || typeof c.email !== "string" || !c.email.includes("@")) return null;

  const email = c.email.trim().toLowerCase().slice(0, 254);
  const name = (typeof c.name === "string" && c.name.trim() ? c.name.trim() : email.split("@")[0]).slice(0, 80);
  return { sub: c.sub, email, name, picture: cleanPicture(c.picture) };
}

/** Only keep a picture address that really is a Google-hosted https image, and ask for a sharper size. */
export function cleanPicture(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 500) return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || !(u.hostname === "googleusercontent.com" || u.hostname.endsWith(".googleusercontent.com"))) return null;
    return u.toString().replace(/=s\d+-c$/, "=s192-c");
  } catch {
    return null;
  }
}
