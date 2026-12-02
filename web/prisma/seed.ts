// Creates starter accounts. Run with:  ./vrc db
//  - Development: the three demo accounts shown on the login screen, a $22.50 starting balance for the
//    demo customer, and the six demo stations with their power banks.
//  - Production (NODE_ENV=production): only the first admin, from ADMIN_EMAIL and ADMIN_PASSWORD.
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { isPlaceholder } from "../lib/geo";
import { DEMO_STATIONS } from "./demoStations";
import { hashPassword } from "../lib/server/crypto";
import { passwordProblem } from "../lib/server/policy";
import { creditCash } from "../lib/server/wallet";

const db = new PrismaClient();
const PROD = process.env.NODE_ENV === "production";

async function upsertUser(u: { role: string; name: string; phone?: string; email?: string; password: string }) {
  const where = u.email ? { email: u.email } : { phone: u.phone };
  const existing = await db.user.findFirst({ where });
  if (existing) {
    console.log(`  exists   ${u.role.padEnd(8)} ${u.email ?? u.phone}`);
    return existing;
  }
  const created = await db.user.create({
    data: { role: u.role, name: u.name, phone: u.phone ?? null, email: u.email ?? null, passwordHash: await hashPassword(u.password) },
  });
  console.log(`  created  ${u.role.padEnd(8)} ${u.email ?? u.phone}`);
  return created;
}

async function seedStations() {
  for (const m of DEMO_STATIONS) {
    const have = await db.station.findUnique({ where: { id: m.id } });
    if (have) {
      // stations from before real positions existed get their demo position (only if nobody has set one)
      if (isPlaceholder({ lat: have.lat, lng: have.lng })) {
        await db.station.update({ where: { id: m.id }, data: { lat: m.lat, lng: m.lng, address: have.address || m.address } });
        console.log(`  placed   station  ${m.id}`);
      } else {
        console.log(`  exists   station  ${m.id}`);
      }
      continue;
    }
    await db.station.create({ data: { id: m.id, code: m.code, name: m.name, venue: m.venue, address: m.address, lat: m.lat, lng: m.lng, status: m.status, slotCount: m.slots.length } });
    for (let i = 0; i < m.slots.length; i++) {
      const charge = m.slots[i];
      if (charge === null) continue;
      const serial = `PB-${m.code.slice(4)}-${i + 1}${randomBytes(2).toString("hex").toUpperCase()}`;
      await db.powerBank.create({ data: { serial, status: "docked", stationId: m.id, slot: i, charge } });
    }
    console.log(`  created  station  ${m.id}`);
  }
}

/** Gives the demo agent a venue and $100 of float, once. (Real agents get theirs from the admin dashboard.) */
async function seedAgent(userId: string) {
  if (await db.agentProfile.findUnique({ where: { userId } })) {
    console.log("  exists   agent profile");
    return;
  }
  await db.$transaction(async (tx) => {
    await tx.agentProfile.create({
      data: { userId, venue: "HICC Main Stage", event: "Harare Tech Expo", stationIds: "hicc,kopje", floatCents: 10_000 },
    });
    await tx.floatEntry.create({ data: { agentId: userId, kind: "issue", amountCents: 10_000, refId: "seed-float", note: "Starting float (demo)" } });
  });
  console.log("  created  agent profile with $100.00 float");
}

/** A few made-up events around the demo stations, so the events panel and map posters have something to show. Dev only. */
async function seedEvents() {
  if ((await db.event.count()) > 0) {
    console.log("  exists   events");
    return;
  }
  const H = 3_600_000;
  const at = (daysFromNow: number, hour: number) => {
    const d = new Date(Date.now() + daysFromNow * 86_400_000);
    d.setHours(hour, 0, 0, 0);
    return d.getTime();
  };
  const list = [
    { title: "Harare Tech Expo", category: "expo", venue: "Harare Intl Conference Centre", address: "Hall 2, Samora Machel Ave", lat: -17.8183, lng: 31.0448, start: Date.now() - 2 * H, end: Date.now() + 6 * H, summary: "Startups, demos and talks on the main stage", price: "Free entry", sponsor: "Demo Organiser", promoted: true, stationIds: "hicc" },
    { title: "Jazz at the Towers", category: "music", venue: "Rainbow Towers Hotel", address: "Lobby bar and terrace", lat: -17.8186, lng: 31.0437, start: at(1, 19), end: at(1, 23), summary: "Live jazz and a sunset terrace", price: "$5 at the door", sponsor: "", promoted: false, stationIds: "rainbow" },
    { title: "Sunday Market", category: "community", venue: "Sam Levy's Village", address: "Borrowdale", lat: -17.7582, lng: 31.0868, start: at(3, 9), end: at(3, 15), summary: "Local food, crafts and music", price: "Free", sponsor: "", promoted: false, stationIds: "sam-levy" },
    { title: "Coffee and Beans Festival", category: "food", venue: "Kopje Plaza", address: "Kopje Plaza, Harare CBD", lat: -17.828, lng: 31.042, start: at(6, 10), end: at(7, 18), summary: "Two days of tastings and barista battles", price: "$3", sponsor: "Demo Roasters", promoted: false, stationIds: "kopje" },
  ];
  for (const e of list) {
    const row = await db.event.create({
      data: { title: e.title, category: e.category, venue: e.venue, address: e.address, lat: e.lat, lng: e.lng, startsAt: new Date(e.start), endsAt: new Date(e.end), summary: e.summary, price: e.price, sponsor: e.sponsor, promoted: e.promoted, stationIds: e.stationIds },
    });
    if (e.title !== "Sunday Market") await db.notification.create({ data: { kind: "event", eventId: row.id, title: `New: ${e.title}`, body: `${e.venue} · ${e.summary}` } });
  }
  console.log(`  created  ${list.length} demo events`);
}

/** Made-up places (with approximate positions) so the Places tab has something in it. Dev only: replace them in the admin dashboard. */
async function seedPlaces(customerId: string) {
  if ((await db.place.count()) > 0) {
    console.log("  exists   places");
    return;
  }
  const list = [
    { name: "Harare Gardens", category: "park", summary: "Shady lawns in the middle of town", description: "A calm green space for picnics, jogging and sunset walks, a few minutes from the CBD.", address: "Between Herbert Chitepo Ave and Park Lane", lat: -17.8262, lng: 31.0428, hours: "Daily, 6am to 6pm", price: "Free entry", stationIds: "kopje", featured: true },
    { name: "Rainbow Towers Pool Terrace", category: "resort", summary: "Pool, cocktails and a view over the city", description: "Day passes, brunch by the pool and live music on weekends.", address: "Samora Machel Ave", lat: -17.8188, lng: 31.0439, hours: "Daily, 8am to 10pm", price: "From $10 day pass", stationIds: "rainbow", featured: true },
    { name: "Sam Levy's Food Court", category: "food", summary: "Lots of food in one place", description: "Burgers, pizza, coffee and dessert, with seating outside for the evening crowd.", address: "Sam Levy's Village, Borrowdale", lat: -17.7584, lng: 31.0866, hours: "Daily, 9am to 9pm", price: "$$", stationIds: "sam-levy", featured: false },
    { name: "Mukuvisi Woodlands", category: "nature", summary: "Walk with giraffe and zebra", description: "Guided walks, horse rides and bird watching just outside the city.", address: "Glenara Ave South", lat: -17.8556, lng: 31.0812, hours: "Daily, 8am to 5pm", price: "$5 per person", stationIds: "", featured: false },
    { name: "Lake Chivero Recreation Park", category: "family", summary: "Boats, braais and a big open lake", description: "A full day out for the family: boat hire, picnic spots and game viewing.", address: "Lake Chivero", lat: -17.912, lng: 30.801, hours: "Daily, 6am to 6pm", price: "$5 per car", stationIds: "", featured: false },
    { name: "Eastgate Rooftop", category: "nightlife", summary: "Music and lights above the mall", description: "Friday and Saturday nights with DJs and food stalls.", address: "Eastgate Mall, Robert Mugabe Rd", lat: -17.8314, lng: 31.0519, hours: "Fri and Sat, 6pm to late", price: "$3 entry", stationIds: "eastgate", featured: false },
  ];
  const ids: string[] = [];
  for (const p of list) ids.push((await db.place.create({ data: p })).id);
  await db.review.create({ data: { userId: customerId, targetKind: "place", targetId: ids[0], rating: 5, comment: "Perfect for a sunset picnic." } });
  await db.post.create({ data: { userId: customerId, targetKind: "place", targetId: ids[0], text: "Golden hour here is unreal." } });
  await db.post.create({ data: { userId: customerId, targetKind: "place", targetId: ids[1], text: "Pool day with the crew!" } });
  console.log(`  created  ${list.length} demo places`);
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const problem = passwordProblem(password);
    if (problem || password.length < 12) throw new Error("ADMIN_PASSWORD must be 12+ characters with letters and numbers, and not a common password.");
    await upsertUser({ role: "admin", name: "Super Admin", email, password });
  } else if (PROD) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first admin.");
  }

  if (!PROD) {
    const customer = await upsertUser({ role: "customer", name: "Tendai", email: "customer@vrcpower.test", phone: "0771234567", password: "Customer123" });
    if (!(await db.ledgerEntry.findFirst({ where: { userId: customer.id } }))) {
      await db.$transaction((tx) => creditCash(tx, customer.id, 2250, { kind: "topup", title: "Top up · EcoCash (demo)", refId: "seed-demo" }));
      console.log("  credited demo customer $22.50");
    }
    const agent = await upsertUser({ role: "agent", name: "Rudo", phone: "0782345678", password: "Agent1234" });
    await seedAgent(agent.id);
    await upsertUser({ role: "admin", name: "Super Admin", email: "admin@vrcpower.test", password: "Admin1234" });
    await seedStations();
    await seedEvents();
    await seedPlaces(customer.id);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
