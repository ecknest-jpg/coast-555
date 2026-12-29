# Garmin Fenix 8 – COAST 555 integration

Status: activity import is implemented in `supabase/functions/garmin-sync` but not yet deployed or tested with real data. Install steps (Dutch): [GARMIN-INSTALLEREN.md](GARMIN-INSTALLEREN.md). Health data is still design only.

## Supported personal integration

Use Garmin Connect Personal API for one person's own, personal and non-commercial use. Official docs:
- https://developer.garmin.com/gc-developer-program/
- https://developer.garmin.com/gc-developer-program/personal/personal-faq/
- https://developer.garmin.com/gc-developer-program/personal/swagger-docs/

The current Personal API documentation exposes endpoints including:
- HRV daily summaries and daily HRV
- Sleep daily data / summaries
- Daily stress summaries
- Daily user summaries
- Body Battery daily reports
- Daily heart rate
- Daily VO2 max / fitness age metrics
- Activity search, activity details and activity file download

Important: the Personal API is pull-based, personal-use only, and may not expose every value shown in Garmin Connect. Confirm exact response schemas and available fields in Garmin's current Swagger docs during implementation. Do not promise real-time watch streaming.

## Authentication and security

1. User creates a Garmin Personal API key in Garmin Connect Web. Garmin displays it once.
2. A private backend stores the API key as an encrypted secret/environment variable, never in this public GitHub repository or browser code.
3. Backend exchanges it for an OAuth2 access token using Garmin's documented Personal API token endpoint.
4. Access tokens expire after 24 hours; no refresh token is provided. Backend obtains a new token when needed.
5. Backend pulls only the user's own data and stores only what is needed for personal coaching.
6. Never ask the user to paste a key or password into chat or public GitHub issues.

The user must keep the integration personal and non-commercial and follow Garmin's current terms and rate limits.

## Data model (normalized internal fields)

- daily_date
- hrv_status, hrv_value, hrv_baseline_range (only if supplied by Garmin)
- resting_heart_rate_bpm
- sleep_score, sleep_duration_minutes
- body_battery_start, body_battery_end, body_battery_min, body_battery_max (only if supplied)
- stress_average / stress_summary
- vo2max_cycling / vo2max_running (only if supplied)
- respiration_rate, spo2 (optional, if returned)
- activity_id, activity_type, start_time, duration_seconds, distance_meters
- avg_hr, max_hr, avg_power, normalized_power, elevation_gain (only if returned)
- source_timestamp, fetched_at, data_quality_flags

Preserve raw Garmin payloads privately for debugging only if needed; avoid collecting unrelated health information.

## Coach logic principles

- Build a personal baseline from a rolling history, ideally 3–4 weeks where available.
- Interpret multi-day trends, not a single HRV or Body Battery reading.
- Combine sleep, HRV trend, resting HR, stress, Body Battery, recent activity load and the user's subjective wellness.
- Explain which signals influenced each suggestion.
- Missing/stale data means "unknown", not "recovered".
- Never auto-increase training load from a single good metric.
- User-reported illness, pain, unusual symptoms or severe fatigue overrides algorithmic readiness.
- This is a training support tool, not a medical diagnostic or emergency service.

## Implementation stages

1. Secure backend and secret storage (not configured).
2. Token acquisition and daily scheduled pulls.
3. Validate payloads against live personal account data.
4. Store normalized records with per-user access control.
5. Connect dashboard cards and coach explanations.
6. Add sync status, retry/rate-limit handling, key expiry reminder and disconnect/delete controls.

## Current UI status

The app's Recovery tab is a placeholder dashboard. It does not display actual Garmin measurements until the backend and user authorization are implemented.
