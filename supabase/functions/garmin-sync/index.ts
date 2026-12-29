import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const asNumber = (...values: unknown[]): number | null => {
  for (const value of values) {
    const n = Number(value);
    if (value !== null && value !== undefined && value !== "" && Number.isFinite(n)) return n;
  }
  return null;
};

const toIsoDate = (value: unknown): string => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = new Date(String(value ?? ""));
  return Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
};

const uuidFrom = async (value: string): Promise<string> => {
  const bytes = new TextEncoder().encode(value);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Gebruik POST." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const personalApiKey = Deno.env.get("GARMIN_PERSONAL_API_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey || !personalApiKey) {
      return json({ error: "Serverconfiguratie ontbreekt. Controleer de Supabase secrets." }, 500);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "Log eerst in bij COAST 555." }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(jwt);
    if (userError || !userData.user) return json({ error: "Je COAST 555-sessie is ongeldig. Log opnieuw in." }, 401);

    // Garmin Personal API keys are exchanged for short-lived access tokens.
    const tokenResponse = await fetch(
      "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token",
      { method: "POST", headers: { Authorization: `ApiKey ${personalApiKey}` } },
    );
    if (!tokenResponse.ok) {
      const detail = await tokenResponse.text();
      return json({ error: `Garmin-tokenaanvraag mislukt (HTTP ${tokenResponse.status}). Controleer of de Personal API-sleutel geldig is.`, detail: detail.slice(0, 300) }, 502);
    }
    const accessToken = (await tokenResponse.text()).trim().replace(/^"|"$/g, "");
    if (!accessToken) return json({ error: "Garmin heeft geen toegangstoken teruggegeven." }, 502);

    // Pull the latest activity page. Garmin Personal API is read-only.
    const activityUrl = new URL("https://personal.connectapi.garmin.com/activitylist-service/activities/search/activities");
    activityUrl.searchParams.set("start", "0");
    activityUrl.searchParams.set("limit", "100");
    const activityResponse = await fetch(activityUrl, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "*/*" },
    });
    if (!activityResponse.ok) {
      const detail = await activityResponse.text();
      return json({ error: `Garmin-activiteiten ophalen mislukt (HTTP ${activityResponse.status}).`, detail: detail.slice(0, 300) }, 502);
    }
    const payload = await activityResponse.json();
    const records = Array.isArray(payload) ? payload :
      Array.isArray(payload?.activities) ? payload.activities :
      Array.isArray(payload?.activityList) ? payload.activityList :
      Array.isArray(payload?.data) ? payload.data : null;
    if (!records) return json({ error: "Onverwacht antwoord van Garmin. Er zijn geen activiteiten geïmporteerd.", responseKeys: Object.keys(payload ?? {}) }, 502);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const rows = [];
    for (const a of records) {
      const id = String(a.activityId ?? a.activity_id ?? a.id ?? "");
      if (!id) continue;
      const duration = asNumber(a.duration, a.movingDuration, a.elapsedDuration) ?? 0;
      const distanceMeters = asNumber(a.distance, a.distanceInMeters);
      const distanceKm = distanceMeters === null ? 0 : distanceMeters / 1000;
      const avgHr = asNumber(a.averageHR, a.avgHr, a.averageHeartRate);
      const avgPower = asNumber(a.averagePower, a.avgPower);
      const sportRaw = String(a.activityType?.typeKey ?? a.activityType?.type ?? a.sport ?? "cycling").toLowerCase();
      const sport = /cycl|bik|indoor.?cycl/.test(sportRaw) ? "cycling" : sportRaw;
      const name = String(a.activityName ?? a.name ?? "Garmin activiteit").slice(0, 180);
      rows.push({
        user_id: userData.user.id,
        client_id: await uuidFrom(`garmin:${id}`),
        activity_date: toIsoDate(a.startTimeLocal ?? a.startTimeGMT ?? a.beginTimestamp ?? a.startTime),
        name,
        sport,
        distance_km: Math.max(0, Number(distanceKm.toFixed(2))),
        duration_seconds: Math.max(0, Math.round(duration)),
        avg_hr: avgHr === null ? null : Math.round(avgHr),
        avg_power: avgPower === null ? null : Math.round(avgPower),
        max_hr: asNumber(a.maxHR, a.maxHr) === null ? null : Math.round(asNumber(a.maxHR, a.maxHr)!),
        elevation_gain_m: asNumber(a.elevationGain, a.elevationGainInMeters),
        source: "garmin",
        external_id: id,
        extra: { garminActivityType: sportRaw, calories: asNumber(a.calories), averageCadence: asNumber(a.averageBikingCadenceInRevPerMinute, a.averageRunCadence), deviceName: a.deviceName ?? null },
      });
    }

    if (rows.length) {
      const { error: upsertError } = await admin.from("activities").upsert(rows, { onConflict: "user_id,client_id" });
      if (upsertError) return json({ error: "Garmin-data opgehaald, maar opslaan in COAST 555 is mislukt.", detail: upsertError.message }, 500);
    }

    return json({
      success: true,
      fetched: records.length,
      imported: rows.length,
      message: `${rows.length} Garmin-activiteiten gecontroleerd en gesynchroniseerd.`,
      newestActivity: rows[0]?.activity_date ?? null,
    });
  } catch (error) {
    return json({ error: "Onverwachte fout tijdens Garmin-synchronisatie.", detail: error instanceof Error ? error.message : String(error) }, 500);
  }
});
