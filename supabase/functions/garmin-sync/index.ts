// COAST 555: haalt Garmin-activiteiten op voor precies één account, dat van de eigenaar.
//
// Benodigde Supabase secrets:
//   GARMIN_PERSONAL_API_KEY  persoonlijke Garmin-sleutel
//   COAST_OWNER_USER_ID      User UID van de eigenaar (Authentication > Users)
//
// De Garmin-sleutel hoort bij één persoon, terwijl iedereen in de app een account kan
// maken. Daarom weigert de functie elk ander account, ook als COAST_OWNER_USER_ID ontbreekt.
// Opslaan gebeurt met de rechten van de ingelogde gebruiker (Row Level Security); de
// service-role sleutel is niet nodig.
//
// Verzoeken (POST):
//   { "preview": true|false, "limit": 1-100 }  activiteiten ophalen; bij preview wordt niets opgeslagen
//   { "activityId": "123" }                    alle details van één activiteit, zonder iets op te slaan
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

const APP_ORIGIN = "https://ecknest-jpg.github.io";
// Zelfde adressen als Garmins eigen client: github.com/garmin/connect-personal-api-python
const GARMIN_BASE = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const ACTIVITIES_PATH = "/activitylist-service/activities/search/activities";
const ACTIVITY_PATH = "/activity-service/activity/";
const DOWNLOAD_PATH = "/download-service/files/activity/";
const ZONES_PATH = "/biometric-service/heartRateZones/v2";
// Zelfde markering als in cloud.js.
const DELETED = "__verwijderd__";
const TIMEOUT_MS = 30_000;

const cors = {
  "Access-Control-Allow-Origin": APP_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

type Garmin = Record<string, unknown>;

type Row = {
  user_id: string;
  client_id: string;
  activity_date: string;
  name: string;
  sport: string;
  distance_km: number;
  duration_seconds: number;
  avg_hr: number | null;
  avg_power: number | null;
  max_hr: number | null;
  elevation_gain_m: number | null;
  source: string;
  external_id: string;
  extra: Record<string, unknown>;
};

type Stored = Pick<Row, "client_id" | "activity_date" | "sport" | "distance_km" | "duration_seconds"> & {
  extra: Record<string, unknown> | null;
};

const asNumber = (...values: unknown[]): number | null => {
  for (const value of values) {
    if (typeof value !== "number" && (typeof value !== "string" || value.trim() === "")) continue;
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
};

// Nul of een onmogelijke waarde betekent "niet gemeten" en wordt dus null, nooit 0.
const measured = (max: number, ...values: unknown[]): number | null => {
  const n = asNumber(...values);
  if (n === null) return null;
  const rounded = Math.round(n);
  return rounded >= 1 && rounded <= max ? rounded : null;
};

const localStart = (a: Garmin): string | null => {
  const local = a.startTimeLocal;
  if (typeof local === "string" && /^\d{4}-\d{2}-\d{2}/.test(local)) return local.slice(0, 19).replace("T", " ");
  // Alleen UTC bekend: omrekenen, anders valt een rit rond middernacht op de verkeerde dag.
  const gmt = a.startTimeGMT;
  if (typeof gmt === "string" && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(gmt)) {
    const date = new Date(gmt.slice(0, 19).replace(" ", "T") + "Z");
    if (!Number.isNaN(date.getTime())) return date.toLocaleString("sv-SE", { timeZone: "Europe/Amsterdam" });
  }
  return null;
};

const CYCLING = new Set([
  "cycling", "road_biking", "gravel_cycling", "mountain_biking", "cyclocross", "track_cycling",
  "indoor_cycling", "virtual_ride",
]);
const INDOOR = new Set(["indoor_cycling", "virtual_ride"]);
const GARMIN_CYCLING_PARENT_ID = 2;

const uuidFrom = async (value: string): Promise<string> => {
  const bytes = new TextEncoder().encode(value);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const toRow = async (a: Garmin, userId: string): Promise<Row | { skipped: string }> => {
  const name = String(a.activityName ?? "").trim().slice(0, 180) || "Garmin-activiteit";
  const id = String(a.activityId ?? "");
  if (!id) return { skipped: `${name}: geen Garmin-nummer` };
  const start = localStart(a);
  if (!start) return { skipped: `${name}: geen datum` };
  const duration = asNumber(a.duration, a.movingDuration, a.elapsedDuration);
  if (duration === null || duration <= 0) return { skipped: `${name} (${start.slice(0, 10)}): geen duur` };

  const type = (a.activityType ?? {}) as { typeKey?: unknown; parentTypeId?: unknown };
  const typeKey = String(type.typeKey ?? "").toLowerCase();
  const isCycling = CYCLING.has(typeKey) || type.parentTypeId === GARMIN_CYCLING_PARENT_ID;
  const meters = asNumber(a.distance);
  const elevation = asNumber(a.elevationGain);

  return {
    user_id: userId,
    client_id: await uuidFrom(`garmin:${id}`),
    activity_date: start.slice(0, 10),
    name,
    sport: isCycling ? "cycling" : typeKey || "unknown",
    distance_km: meters === null ? 0 : Math.max(0, Number((meters / 1000).toFixed(2))),
    duration_seconds: Math.round(duration),
    avg_hr: measured(250, a.averageHR, a.averageHr),
    avg_power: measured(2500, a.avgPower, a.averagePower),
    max_hr: measured(250, a.maxHR, a.maxHr),
    elevation_gain_m: elevation === null || elevation < 0 ? null : elevation,
    source: "garmin",
    external_id: id,
    extra: {
      garminActivityType: typeKey || null,
      startTimeLocal: start,
      indoor: INDOOR.has(typeKey),
      // De databasekolom staat geen lege afstand toe; hier blijft zichtbaar dat 0 "onbekend" is.
      distanceMissing: meters === null,
      normalizedPower: measured(2500, a.normPower),
      calories: asNumber(a.calories),
      averageCadence: asNumber(a.averageBikingCadenceInRevPerMinute),
    },
  };
};

const similar = (a: number, b: number) => Math.abs(a - b) <= 0.1 * Math.max(a, b);

// Dezelfde rit kan er al staan via handmatige invoer of CSV, of op twee Garmins zijn opgenomen.
// We melden dat alleen; er wordt nooit automatisch iets verwijderd.
const looksSame = (a: Stored, b: Stored): boolean => {
  if (a.client_id === b.client_id || a.activity_date !== b.activity_date || a.sport !== b.sport) return false;
  const [startA, startB] = [a.extra?.startTimeLocal, b.extra?.startTimeLocal];
  if (typeof startA === "string" && typeof startB === "string") {
    const gap = Math.abs(Date.parse(startA.replace(" ", "T") + "Z") - Date.parse(startB.replace(" ", "T") + "Z"));
    if (gap > 30 * 60_000) return false;
  }
  const [kmA, kmB] = [Number(a.distance_km), Number(b.distance_km)];
  return similar(a.duration_seconds, b.duration_seconds) && (!kmA || !kmB || similar(kmA, kmB));
};

const garminProblem = (step: string, status: number): Response => {
  console.error(`Garmin ${step}: HTTP ${status}`);
  const hint = status === 401 || status === 403
    ? "Garmin accepteert de sleutel niet. Mogelijk is die verlopen of verkeerd opgeslagen."
    : status === 429
    ? "Garmin vindt dat we te vaak vragen. Probeer het over een uur opnieuw."
    : "Garmin geeft een storing of het adres klopt niet.";
  return json({ error: `${hint} (${step}, code ${status})` }, 502);
};

type Fetcher = (path: string, accept?: string) => Promise<Response>;

// Serienummers van apparaten en accountgegevens gaan niet mee naar de browser.
const details = async (id: string, garmin: Fetcher): Promise<Response> => {
  const [activity, workouts, zones, file] = await Promise.all([
    garmin(ACTIVITY_PATH + id),
    garmin(`${ACTIVITY_PATH}${id}/workouts`).catch(() => null),
    garmin(ZONES_PATH).catch(() => null),
    garmin(DOWNLOAD_PATH + id, "application/zip, application/octet-stream").catch(() => null),
  ]);
  if (activity.status === 404) return json({ error: "Deze activiteit staat niet meer in Garmin Connect." }, 404);
  if (!activity.ok) return garminProblem("details ophalen", activity.status);
  const optional = async (res: Response | null) => {
    const value = res?.ok ? await res.json().catch(() => null) : null;
    return Array.isArray(value) ? value : [];
  };
  const a = await activity.json();
  const sensors = Array.isArray(a?.metadataDTO?.sensors) ? a.metadataDTO.sensors : [];
  if (file && !file.ok) console.error(`Garmin bestand ophalen: HTTP ${file.status}`);
  return json({
    summary: a?.summaryDTO ?? {},
    description: a?.description ?? null,
    location: a?.locationName ?? null,
    eventType: a?.eventTypeDTO?.typeKey ?? null,
    personalRecord: a?.metadataDTO?.personalRecord === true,
    sensors: sensors.map((s: Garmin) => [s.manufacturer, s.productName ?? s.antplusDeviceType ?? s.bleDeviceType].filter(Boolean).join(" "))
      .filter(Boolean),
    workouts: await optional(workouts),
    heartRateZones: await optional(zones),
    file: file?.ok ? encodeBase64(await file.arrayBuffer()) : null,
  });
};

const publicKey = (): string | undefined => {
  try {
    const key = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default;
    if (key) return key;
  } catch { /* val terug op de oudere sleutel */ }
  return Deno.env.get("SUPABASE_ANON_KEY");
};

const handle = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Gebruik POST." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = publicKey();
    if (!supabaseUrl || !supabaseKey) return json({ error: "De Supabase-instellingen ontbreken." }, 500);

    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "Log eerst in bij COAST 555." }, 401);

    const db = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await db.auth.getUser(jwt);
    if (userError || !user) return json({ error: "Je sessie is verlopen. Log opnieuw in." }, 401);

    const owner = Deno.env.get("COAST_OWNER_USER_ID")?.trim().toLowerCase();
    if (!owner) return json({ error: "COAST_OWNER_USER_ID is nog niet ingesteld in Supabase." }, 403);
    if (user.id.toLowerCase() !== owner) {
      return json({ error: "Dit account mag geen Garmin-gegevens ophalen." }, 403);
    }

    const garminKey = Deno.env.get("GARMIN_PERSONAL_API_KEY")?.trim();
    if (!garminKey) return json({ error: "GARMIN_PERSONAL_API_KEY is nog niet ingesteld in Supabase." }, 500);

    const options = await req.json().catch(() => null);
    const activityId = options?.activityId === undefined ? null : String(options.activityId);
    if (activityId !== null && !/^[1-9]\d{0,18}$/.test(activityId)) {
      return json({ error: "Ongeldig activiteitnummer." }, 400);
    }
    // Alleen een uitdrukkelijke preview:false slaat op.
    const preview = options?.preview !== false;
    const limit = Math.min(100, Math.max(1, Math.trunc(asNumber(options?.limit) ?? 10)));

    const tokenResponse = await fetch(GARMIN_BASE + TOKEN_PATH, {
      method: "POST",
      headers: { Accept: "*/*", Authorization: `ApiKey ${garminKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!tokenResponse.ok) return garminProblem("aanmelden", tokenResponse.status);
    const token = (await tokenResponse.text()).trim();
    if (!token) return json({ error: "Garmin gaf geen toegang terug." }, 502);

    const garmin: Fetcher = (path, accept = "application/json") =>
      fetch(GARMIN_BASE + path, {
        headers: { Accept: accept, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    if (activityId !== null) return await details(activityId, garmin);

    const activityResponse = await garmin(`${ACTIVITIES_PATH}?start=0&limit=${limit}`);
    if (!activityResponse.ok) return garminProblem("activiteiten ophalen", activityResponse.status);
    const records = await activityResponse.json();
    if (!Array.isArray(records)) {
      return json({ error: "Garmin stuurde gegevens in een onverwachte vorm. Er is niets opgeslagen." }, 502);
    }

    const skipped: string[] = [];
    const byId = new Map<string, Row>();
    for (const record of records) {
      const row = await toRow(record ?? {}, user.id);
      if ("skipped" in row) skipped.push(row.skipped);
      else byId.set(row.client_id, row);
    }
    const rows = [...byId.values()].sort((a, b) => b.activity_date.localeCompare(a.activity_date));

    let stored: Stored[] = [];
    let deleted = new Set<string>();
    if (rows.length) {
      const { data, error } = await db.from("activities")
        .select("client_id,activity_date,sport,distance_km,duration_seconds,extra,notes")
        .eq("user_id", user.id)
        .gte("activity_date", rows[rows.length - 1].activity_date)
        .lte("activity_date", rows[0].activity_date);
      if (error) {
        console.error("Bibliotheek lezen:", error.message);
        return json({ error: "Je COAST 555-bibliotheek kon niet worden gelezen. Er is niets opgeslagen." }, 500);
      }
      stored = data ?? [];
      deleted = new Set((data ?? []).filter((s) => s.notes === DELETED).map((s) => s.client_id));
    }

    if (!preview && rows.length) {
      const { error } = await db.from("activities").upsert(rows, { onConflict: "user_id,client_id" });
      if (error) {
        console.error("Opslaan:", error.message);
        return json({ error: "De ritten zijn opgehaald, maar opslaan is mislukt." }, 500);
      }
    }

    const known = new Set(stored.map((s) => s.client_id));
    return json({
      preview,
      fetched: records.length,
      saved: preview ? 0 : rows.length,
      skipped,
      activities: rows.map((row) => ({
        date: row.activity_date,
        name: row.name,
        sport: row.sport,
        garminType: row.extra.garminActivityType,
        km: row.extra.distanceMissing ? null : row.distance_km,
        minutes: Math.round(row.duration_seconds / 60),
        hr: row.avg_hr,
        power: row.avg_power,
        alreadyStored: known.has(row.client_id),
        deleted: deleted.has(row.client_id),
        possibleDuplicate: !deleted.has(row.client_id) &&
          [...stored, ...rows].some((other) => !deleted.has(other.client_id) && looksSame(row, other)),
      })),
    });
  } catch (error) {
    // Alleen het soort fout loggen: de tekst kan een sleutel of token bevatten.
    const kind = error instanceof Error ? error.name : "onbekend";
    console.error("Onverwachte fout:", kind);
    return json({
      error: kind === "TimeoutError"
        ? "Garmin reageert niet op tijd. Probeer het later opnieuw."
        : "Er ging onverwacht iets mis bij het ophalen van je Garmin-gegevens.",
    }, 500);
  }
};

Deno.serve(handle);
