// Copies the Google sign-in keys from the JSON file you downloaded from Google Cloud into web/.env,
// so you never have to open the file or paste the secret anywhere.
//
//   node scripts/add-google.mjs "../../the correct for VRC.json"
//
// (run from the web folder; the path is the JSON file Google gave you)
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('Usage: node scripts/add-google.mjs "<path to the Google JSON file>"');
  process.exit(1);
}
const j = JSON.parse(readFileSync(file, "utf8"));
const c = j.web ?? j.installed;
if (!c?.client_id || !c?.client_secret) {
  console.error("That file doesn't look like a Google OAuth client file (no client_id / client_secret).");
  process.exit(1);
}

const envPath = ".env";
let env = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
const set = (key, value) => {
  const line = `${key}="${value}"`;
  const re = new RegExp(`^${key}=.*$`, "m");
  env = re.test(env) ? env.replace(re, () => line) : `${env.replace(/\n*$/, "\n")}${line}\n`;
};
set("GOOGLE_CLIENT_ID", c.client_id);
set("GOOGLE_CLIENT_SECRET", c.client_secret);
writeFileSync(envPath, env);
console.log("Done. GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are now in web/.env (the secret was not printed).");
console.log("Restart the dev server. In Google Cloud, add these under Authorized redirect URIs:");
console.log("  http://localhost:3000/api/auth/google/callback");
console.log("  (and https://YOUR-PUBLIC-ADDRESS/api/auth/google/callback once you have one)");
