// Draaien: deno test -A supabase/functions/garmin-sync/
// Alle netwerkverzoeken zijn nagemaakt; er is geen sleutel of Garmin-account nodig.
import { assert, assertEquals } from "jsr:@std/assert@1";

const OWNER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const KEY = "geheime-testsleutel";

let handler: (req: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: typeof handler) => { handler = h; };
await import("./index.ts");

type Call = { url: string; method: string; auth: string | null; body: string };
let calls: Call[] = [];
let userId = OWNER;
let garmin: unknown = [];
let stored: unknown[] = [];
let tokenStatus = 200;
let tokenThrows = false;
let fileStatus = 200;
let activityStatus = 200;
const activity = {
  summaryDTO: { averageHR: 120 }, locationName: "Gorinchem", userProfileId: 99,
  metadataDTO: { sensors: [{ manufacturer: "GARMIN", productName: "HRM", serialNumber: 12345 }], userInfoDto: { fullname: "Naam" } },
};

globalThis.fetch = async (input, init) => {
  const req = new Request(input as Request, init);
  calls.push({ url: req.url, method: req.method, auth: req.headers.get("authorization"), body: await req.text() });
  const reply = (body: unknown, status = 200) => Response.json(body, { status });
  if (req.url.includes("/auth/v1/user")) return userId ? reply({ id: userId, aud: "authenticated" }) : reply({ msg: "bad" }, 401);
  if (req.url.includes("/personal-api-key/token")) {
    if (tokenThrows) throw new TypeError(`fout met ${KEY}`);
    return new Response("jwt-token\n", { status: tokenStatus });
  }
  if (req.url.includes("/workouts") || req.url.includes("heartRateZones")) return reply([]);
  if (req.url.includes("/download-service/")) return new Response(new Uint8Array([80, 75, 3, 4]), { status: fileStatus });
  if (req.url.includes("/activity-service/activity/")) return reply(activity, activityStatus);
  if (req.url.includes("/activitylist-service/")) return reply(garmin);
  if (req.url.includes("/rest/v1/activities")) return req.method === "GET" ? reply(stored) : new Response(null, { status: 201 });
  throw new Error("Onverwacht adres " + req.url);
};

const ride = (extra = {}) => ({
  activityId: 1, activityName: "Rondje", startTimeLocal: "2026-12-27 10:00:00",
  activityType: { typeKey: "road_biking", parentTypeId: 2 }, distance: 60000, duration: 7200,
  averageHR: 135.4, maxHR: 160, avgPower: 180, elevationGain: 200, ...extra,
});

const run = async (body: unknown = { preview: false, limit: 100 }, headers: HeadersInit = { Authorization: "Bearer user-jwt" }) => {
  calls = [];
  const res = await handler(new Request("https://x.test/garmin-sync", { method: "POST", headers, body: JSON.stringify(body) }));
  const text = await res.text();
  return { status: res.status, text, data: JSON.parse(text) };
};
const garminCalls = () => calls.filter((c) => c.url.includes("garmin.com"));
const writes = () => calls.filter((c) => c.url.includes("/rest/v1/") && c.method !== "GET");
const savedRows = () => JSON.parse(writes()[0].body);

const test = (name: string, fn: () => Promise<void>) =>
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn: async () => {
    Deno.env.set("SUPABASE_URL", "https://project.test");
    Deno.env.set("SUPABASE_ANON_KEY", "publiek");
    Deno.env.delete("SUPABASE_PUBLISHABLE_KEYS");
    Deno.env.set("COAST_OWNER_USER_ID", OWNER);
    Deno.env.set("GARMIN_PERSONAL_API_KEY", KEY);
    userId = OWNER; garmin = [ride()]; stored = []; tokenStatus = 200; tokenThrows = false; fileStatus = 200; activityStatus = 200;
    await fn();
  } });

test("een ander account wordt geweigerd voordat Garmin wordt benaderd", async () => {
  userId = OTHER;
  const r = await run();
  assertEquals([r.status, garminCalls().length, writes().length], [403, 0, 0]);
});

test("zonder ingestelde eigenaar komt niemand erin", async () => {
  for (const value of [null, "", "  "]) {
    if (value === null) Deno.env.delete("COAST_OWNER_USER_ID"); else Deno.env.set("COAST_OWNER_USER_ID", value);
    const r = await run();
    assertEquals([r.status, garminCalls().length], [403, 0]);
  }
});

test("zonder of met ongeldige login geen toegang", async () => {
  assertEquals((await run({}, {})).status, 401);
  userId = "";
  assertEquals((await run()).status, 401);
  assertEquals(garminCalls().length, 0);
});

test("de eigenaar kan ophalen en opslaan, met eigen rechten", async () => {
  const r = await run();
  assertEquals([r.status, r.data.saved], [200, 1]);
  assertEquals(garminCalls().map((c) => [c.method, c.auth]), [["POST", `ApiKey ${KEY}`], ["GET", "Bearer jwt-token"]]);
  assertEquals(writes()[0].auth, "Bearer user-jwt");
  const [row] = savedRows();
  assertEquals([row.user_id, row.activity_date, row.distance_km, row.duration_seconds, row.avg_hr, row.avg_power, row.sport],
    [OWNER, "2026-12-27", 60, 7200, 135, 180, "cycling"]);
});

test("voorbeeld slaat niets op, ook als preview niet is meegegeven", async () => {
  for (const body of [{ preview: true }, {}, null, { preview: "false" }]) {
    const r = await run(body);
    assertEquals([r.status, r.data.preview, r.data.saved, writes().length], [200, true, 0, 0]);
  }
});

test("ontbrekend of nul vermogen en hartslag blijven leeg", async () => {
  garmin = [ride({ avgPower: undefined, averageHR: null }), ride({ activityId: 2, avgPower: 0, averageHR: 0, maxHR: 0, elevationGain: -1 })];
  await run();
  for (const row of savedRows()) assertEquals([row.avg_power, row.avg_hr], [null, null]);
});

test("zonder datum of duur wordt overgeslagen in plaats van geraden", async () => {
  garmin = [ride({ startTimeLocal: undefined }), ride({ activityId: 2, duration: null }), ride({ activityId: 3 })];
  const r = await run();
  assertEquals([r.data.saved, r.data.skipped.length], [1, 2]);
});

test("alleen UTC-tijd valt op de Nederlandse dag", async () => {
  garmin = [ride({ startTimeLocal: null, startTimeGMT: "2026-12-26 23:30:00" })];
  await run();
  assertEquals(savedRows()[0].activity_date, "2026-12-27");
});

test("activiteitstypes", async () => {
  const types: [unknown, string][] = [
    [{ typeKey: "indoor_cycling" }, "cycling"], [{ typeKey: "virtual_ride" }, "cycling"],
    [{ typeKey: "nieuw_fietstype", parentTypeId: 2 }, "cycling"], [{ typeKey: "walking", parentTypeId: 17 }, "walking"],
    [{ typeKey: "motorcycling_v2" }, "motorcycling_v2"], [undefined, "unknown"],
  ];
  garmin = types.map(([activityType], i) => ride({ activityId: i + 1, activityType }));
  await run();
  assertEquals(savedRows().map((r: { sport: string }) => r.sport), types.map((t) => t[1]));
});

test("opnieuw ophalen geeft hetzelfde nummer; dubbele invoer wordt samengevoegd", async () => {
  garmin = [ride(), ride()];
  await run();
  const first = savedRows();
  assertEquals(first.length, 1);
  assert(writes()[0].url.includes("on_conflict=user_id%2Cclient_id"));
  await run();
  assertEquals(savedRows()[0].client_id, first[0].client_id);
});

test("mogelijke dubbele rit wordt gemeld", async () => {
  stored = [{ client_id: "handmatig", activity_date: "2026-12-27", sport: "cycling", distance_km: 59.5, duration_seconds: 7000, extra: {} }];
  assertEquals((await run()).data.activities[0].possibleDuplicate, true);
  stored = [{ client_id: "handmatig", activity_date: "2026-12-27", sport: "cycling", distance_km: 20, duration_seconds: 3000, extra: {} }];
  assertEquals((await run()).data.activities[0].possibleDuplicate, false);
  // Twee gelijke ritten op andere tijdstippen (heen en terug) zijn geen dubbele.
  stored = [];
  garmin = [ride(), ride({ activityId: 2, startTimeLocal: "2026-12-27 15:00:00" })];
  assert((await run()).data.activities.every((a: { possibleDuplicate: boolean }) => !a.possibleDuplicate));
});

test("foutmeldingen lekken de sleutel niet en slaan niets op", async () => {
  tokenThrows = true;
  let r = await run();
  assertEquals([r.status, r.text.includes(KEY)], [500, false]);
  tokenThrows = false; tokenStatus = 401;
  r = await run();
  assertEquals([r.status, r.text.includes(KEY), writes().length], [502, false, 0]);
  tokenStatus = 200; garmin = { vreemd: true };
  r = await run();
  assertEquals([r.status, writes().length], [502, 0]);
});

test("alleen de eigen website krijgt toestemming van de browser", async () => {
  const res = await handler(new Request("https://x.test", { method: "OPTIONS" }));
  assertEquals(res.headers.get("access-control-allow-origin"), "https://ecknest-jpg.github.io");
});

test("details van één activiteit, zonder serienummers, accountgegevens of opslaan", async () => {
  const r = await run({ activityId: "123" });
  assertEquals([r.status, writes().length, r.data.summary.averageHR, r.data.location, r.data.sensors, r.data.file],
    [200, 0, 120, "Gorinchem", ["GARMIN HRM"], "UEsDBA=="]);
  assert(!/12345|Naam|"99"/.test(r.text));
});

test("details zonder origineel bestand blijven bruikbaar", async () => {
  fileStatus = 404;
  const r = await run({ activityId: "123" });
  assertEquals([r.status, r.data.file, r.data.summary.averageHR], [200, null, 120]);
  activityStatus = 404;
  assertEquals((await run({ activityId: "123" })).status, 404);
});

test("details: alleen cijfers als nummer en alleen voor de eigenaar", async () => {
  for (const activityId of ["../x", "1/2", "", "0", null, "1?a=b"]) {
    assertEquals([(await run({ activityId })).status, garminCalls().length], [400, 0]);
  }
  userId = OTHER;
  assertEquals([(await run({ activityId: "123" })).status, garminCalls().length], [403, 0]);
});

test("verwijderde activiteiten geven geen dubbelmelding", async () => {
  stored = [{ client_id: "oud", activity_date: "2026-12-27", sport: "cycling", distance_km: 60, duration_seconds: 7200, extra: {}, notes: "__verwijderd__" }];
  const r = await run();
  assertEquals([r.data.activities[0].possibleDuplicate, "notes" in savedRows()[0]], [false, false]);
});
