# Ridgecast architecture and API reference

[Open Ridgecast](https://cjessett.github.io/ridgecast/) · [App setup](../README.md) · [WeatherNext operations](../automation/README.md) · [XC model and releases](https://github.com/cjessett/WN3-PG/tree/work/sb-baseline)

GitHub Pages serves the app. The browser combines cached forecasts, precomputed soaring estimates and public snapshots. Opening a tab does not start a Google Cloud job or retrain a model.

## How data reaches a pilot

Arrows show data flow. The dotted paths show a fallback and usage analytics.

```mermaid
flowchart TD
    Weather["Open-Meteo and NWS"] --> Edge["Cloudflare Worker and edge cache"]
    Models["WeatherNext 3 and NOAA HRRR"] --> Run["Google Cloud Run jobs"]
    Timer["Cloud Scheduler"] --> Run
    Run --> Store["Private Cloud Storage"]
    Store --> Run
    Run -->|Signed forecasts| KV["Cloudflare Worker and KV"]
    Sources["XContest, stations, cameras and YouTube"] --> Actions["GitHub Actions"]
    Actions --> Data["Ridgecast data branch"]
    Data -->|Flight outcomes| Run
    Actions --> Pages["GitHub Pages"]
    Pages --> App["Ridgecast in the browser"]
    Edge --> App
    KV --> App
    Data --> App
    Live["Live stations and YouTube"] --> Edge
    Maps["Map tiles, camera images and pilot tracking"] --> App
    Weather -.->|Direct fallback| App
    App -.-> PostHog["PostHog US"]
    Store --> Reports["WN3-PG Actions and GitHub issue"]
```

Both Cloudflare boxes represent the **same Worker**. Its edge cache fetches public weather on demand. Its KV store holds previously published lift and XC results. A missing KV entry never triggers a paid weather extraction.

| App area | Primary path | When data is missing |
|---|---|---|
| Overview and Hourly | Open-Meteo Best Match through the Worker | The browser retries the provider directly. The discussion also has a GitHub snapshot. |
| Forecast | Four model requests, browser-calculated median and lift estimates, plus WeatherNext lift | The median uses available models. A missing WN3 feed can leave its rows empty while other models work. |
| Santa Barbara XC | WN3-PG publishes a separate daily ranking feed. The eligible morning forecast blends WN3 with route-weighted HRRR neighbors today and standard HRRR neighbors tomorrow. | WN3 supplies the underlying ranking when a hybrid is unavailable. Later cycles can retain a previous morning estimate. No valid XC feed means no XC rating. |
| Live | Browser merges station feeds and snapshots, then loads map tiles and camera frames directly. | Individual upstreams can be missing or delayed. Check the observation and image timestamps. |
| Flights and heatmap | Recent flights and annual files from GitHub | The Pages deployment includes a fallback copy that may be older. |

## How automatic updates work

The time shown for a page refresh, the weather model’s initialization time and the last flight used for training can all differ. A new forecast can use the same trained model as yesterday.

| What changes | Trigger | What happens |
|---|---|---|
| Website code | Eligible push to Ridgecast `main` | [Pages workflow](../.github/workflows/deploy.yml) tests and builds the site, copies a backup snapshot from `data` and deploys it. Worker and Cloud Run code changes need their own deployments. |
| Live data and flights | [Live workflow](../.github/workflows/live.yml) every five minutes | Refreshes observations, camera metadata, video and discussion. Rechecks the past week of flights and publishes JSON to `data` without rebuilding the site. |
| Historical flights | [Archive workflow](../.github/workflows/archive.yml) every ten minutes or manual recovery | Continues missing historical batches and saves progress. A completed backfill skips further import requests. |
| Open browser | Live every two minutes, Flights every five minutes, other visible tabs after about 20 minutes | The client requests data again. The refresh button clears browser memory and asks again. The edge or provider can still return the same forecast. Relative age labels tick every 30 seconds. |
| WeatherNext lift | Four scheduled runs per day | The extractor checks for a usable cycle and can reuse the last valid snapshot. The publisher sends both lift calculations together. |
| XC potential | Every 30 minutes, October through May | Checks the 00, 06, 12 and 18 UTC cycles after a three-hour processing allowance. Waits for compatible surface and ensemble data. Skips published cycles. The 12 UTC morning cycle can add HRRR. Same-day scoring stops at 11 AM Pacific. Later runs can carry an earlier estimate forward. |
| Training and release | Sunday at 04:17 Pacific | The weekly job reconciles outcomes, builds candidate models, evaluates earlier candidates and records separate decisions by forecast lead. |
| Notifications | [Training workflow](https://github.com/cjessett/WN3-PG/actions/workflows/training.yml) every three hours at minute 37 UTC | Posts new results and publication confirmations to the **XC training updates** issue. During the season the publication check fails if it finds no completed XC forecast in the last 21 hours. |

Schedules are configured targets. Provider delays, failed jobs and GitHub scheduling can move actual publication later.

### From a new flight to a model update

1. **Save the forecast first.** WN3-PG stores each issued prediction privately with its target date, initialization, lead and model version. The morning run records eligible HRRR weather inputs after the learning update is deployed. The publisher writes a marker for dates sent successfully.
2. **Match outcomes by Pacific date.** The weekly job reads one fixed revision of the flight archive. WN3 can use provisional outcomes after two days. Missing coverage stays unknown. A covered date without an uploaded flight is different from missing coverage. Both source date buckets need final checks, so release evidence takes at least 16 Pacific calendar days.
3. **Test a fixed candidate on later days.** The current model keeps serving while the candidate makes private predictions. Only comparable forecasts issued before the cutoff count. New builds wait while the current comparison collects evidence.
4. **Decide independently.** WN3 evaluates triangle and one-way outcomes by lead, including rare 100 km and 120 km days. HRRR evaluates today’s and tomorrow’s rankings and launch corrections separately. Its ranking tests require more than 2% relative improvement in average precision and protect Excellent alerts. Launch error must improve by at least two minutes. Both HRRR tests need at least 30 finalized pairs and 95% coverage of eligible recorded predictions.
5. **Verify publication.** A hold keeps the existing model. A promotion selects a version for a later eligible cycle. The GitHub reporter checks the served version and published date before confirming use. Two qualifying HRRR losses against the previous version with new evidence trigger rollback and pause that component. [Full release and rollback rules](https://github.com/cjessett/WN3-PG/blob/work/sb-baseline/docs/retraining-runbook.md).

**Example.** A Saturday flight can appear on the Flights tab within minutes of collection. It is too recent for Sunday’s WN3 training and cannot immediately change Monday’s rating. Monday’s rating can still change when a new weather forecast arrives.

### Where to check an update

- For stale flights or station snapshots, compare [Ridgecast Actions](https://github.com/cjessett/ridgecast/actions) with the [latest data commit](https://github.com/cjessett/ridgecast/commits/data/).
- For stale XC or lift, compare the public feeds’ `init` timestamps below. Check the corresponding Cloud Run job and publication marker. A successful job can be waiting for the next usable cycle.
- For model changes, subscribe to [XC training updates](https://github.com/cjessett/WN3-PG/issues?q=is%3Aissue%20%22XC%20training%20updates%22) and enable GitHub email notifications for subscribed threads. See the [report glossary](https://github.com/cjessett/WN3-PG/blob/main/docs/notifications.md). The headline decision applies to WN3. HRRR decisions appear separately once the new jobs have run.

## Cloudflare API

Base URL **[ridgecast-worker.cjessett.workers.dev](https://ridgecast-worker.cjessett.workers.dev)**. Paths are case-sensitive. Omit query strings. Public reads use GET and return JSON. The Worker sets browser CORS for `https://cjessett.github.io` and applies per-IP limits of 120 weather, wind and video requests combined and 30 other requests per 60 seconds. Derived feeds also use geographic access checks.

| Method and path | Request and response |
|---|---|
| `GET /weather/forecast/{site}/{model}` | Hourly launch, town and optional lower-site forecasts. Best Match includes seven daily summaries. |
| `GET /weather/lift/{point}/{model}` | Hourly atmospheric profiles for local lift calculations. Use a named model. Points include the three sites plus `ej` and `peak`. |
| `GET /weather/skyport` | Seven-day Skyport profile used for the Santa Barbara cloud estimate. |
| [GET /stations.json](https://ridgecast-worker.cjessett.workers.dev/stations.json) | Local public stations from SB Live Lapse and MesoWest. Returns `stations` and `generatedAt`. Each station has its own observation time, speed in mph and temperature in °F when available. |
| [GET /video.json](https://ridgecast-worker.cjessett.workers.dev/video.json) | Latest California Weather Watch upload with `id`, `title`, `posted`, `uploads` and `generatedAt`. |
| `GET /weather/report` | Latest Los Angeles/Oxnard forecast discussion, issuance and extracted messages. |
| [GET /forecast.json](https://ridgecast-worker.cjessett.workers.dev/forecast.json) | Standard WeatherNext lift. Each site has up to 21 Pacific local time slots at 09, 12 and 15. |
| [GET /parcel.json](https://ridgecast-worker.cjessett.workers.dev/parcel.json) | Alternative parcel calculation for comparisons, with the same shape as the standard feed. |
| [GET /xc.json](https://ridgecast-worker.cjessett.workers.dev/xc.json) | Santa Barbara XC results keyed by Pacific target date, up to eight dates spanning D+0 through D+7. |
| `POST /publish` | Private Ridgecast job writes matching `forecast` and `parcel` objects to KV key `soaring-v1`. |
| `POST /publish-xc` | Private WN3-PG job writes the XC object to KV key `xc-v2`. Existing dates win when the same cycle is retried. |

**Parameters.** Sites are `sb`, `ojai` and `pine`. Models are `blend` (Best Match), `HRRR`, `RRFS`, `ECMWF` and `GFS`. Median and All models are browser views. Try [Santa Barbara HRRR](https://ridgecast-worker.cjessett.workers.dev/weather/forecast/sb/HRRR).

**Live feeds.** Both routes accept HEAD and cache successful responses for 90 seconds. Unavailable upstreams can return 503. GitHub snapshots remain available to the browser. See [deployment and verification](../automation/README.md#live-wind-and-video).

**Weather cache.** The four weather routes return `{data, at}`, where `at` is the fetch time in Unix milliseconds. The `X-Ridgecast-Cache` header reports HIT, MISS or STALE. Refresh starts after 15 minutes, or 60 minutes for ECMWF and GFS. The edge can serve a cached response less than three hours old during refresh. Forecast cache keys rotate at Pacific midnight. The discussion uses a separate key.

**Derived feeds.** The `init` field is model initialization in Unix milliseconds. Lift feeds expire after 24 hours and use `sites.{site}[]` with local `time`, `tol` in feet MSL and `strength` in m/s. Null means unavailable. XC expires after 30 hours. Each `days.YYYY-MM-DD` entry contains `triangle100` and `free100` percentiles, `route` (triangle, free or mixed) and `launch` (minute range or null). Optional fields are `downwind` (E/W), `hybrid` (short-range percentile) and `hrrrLaunch` (minutes after Pacific midnight). Percentiles rank conditions. A 90th percentile rating does not mean a 90% chance of a 100 km flight.

**Publishing and errors.** Only the jobs hold the signing secret. They send JSON up to 20,000 bytes with `X-Time` in Unix seconds and `X-Signature` as HMAC-SHA256 over the timestamp, a dot and the exact body. The Worker allows two minutes of clock skew and returns `{init}` on success. Responses include 401 for failed authentication, 403 for denied access, 404 for unsupported routes, 409 for older cycles, 413 for missing or invalid body size, 422 for rejected data, 429 for throttling and 503 for expired, missing or failed feeds. See [routing and validation](../automation/cloudflare/worker.mjs) and [weather caching](../automation/cloudflare/weather-cache.mjs).

## Data sources and integrations

Unless specified, reads use HTTPS GET. These are the endpoints used by the app and its jobs. Links that simply open another forecast tool do not supply Ridgecast data.

| Source and endpoint | Caller and purpose |
|---|---|
| Open-Meteo `api.open-meteo.com/v1/forecast` | Worker or browser. Coordinates, elevation, hourly fields, timezone, forecast days and model come from [weather.js](../src/weather.js). Provider IDs are `best_match`, `ncep_hrrr_conus`, `ncep_rrfs_conus`, `ecmwf_ifs025` and `ncep_gfs_global`. |
| NWS `api.weather.gov/products/types/AFD/locations/LOX` then `/products/{id}` | Worker and browser retrieve the latest discussion. The snapshot job first tries Iowa Environmental Mesonet (IEM) `mesonet.agron.iastate.edu/cgi-bin/afos/retrieve.py?pil=AFDLOX&fmt=text&limit=1`, then NWS JSON and finally `forecast.weather.gov/product.php` for AFDLOX HTML. |
| Ridgecast Wind `ridgecast-worker.cjessett.workers.dev/stations.json` and `/video.json` | Browser supplements station snapshots and checks for newer California Weather Watch uploads. These routes share the weather Worker and its public weather rate limit. |
| IEM `mesonet.agron.iastate.edu/api/1/currents.json?wfo=LOX&minutes=180` | Browser and snapshot job read regional observations. |
| NOAA MADIS `madis-data.ncep.noaa.gov/madisPublic/cgi-bin/madisXmlPublicDir` | [Station collector](../scripts/madis.py) reads XML for local stations. |
| `sb-live-lapse.com/station_state.json` and `mesowest.utah.edu/cgi-bin/droman/meso_table_mesodyn.cgi` | [Observation adapters](../src/server.js) read local stations and station-specific MesoWest tables. |
| `api.synopticdata.com/v2/stations/latest` and `aviationweather.gov/api/data/metar` | Optional server-side Synoptic lookup with `SYNOPTIC_TOKEN`. Regional fallback order is IEM then METAR. |
| `cameras.alertcalifornia.org/public-camera-data/all_cameras-v3.json` and `/{camera}/latest-frame.jpg` under the same directory | Snapshot job reads metadata. The browser loads the image separately. A working camera console does not guarantee a fresh public JPEG. |
| `www.xcontest.org/api/data/?flights/world/{season}=` | [Importer](../scripts/flights.mjs) uses the Actions secret `XCONTEST_KEY`, date/site filters and pagination. Recent and archive jobs publish normalized public flights. |
| `www.youtube.com/feeds/videos.xml?channel_id=…` and `www.youtube.com/watch?v=…` | Snapshot and [video date](../scripts/videos.mjs) jobs collect channel metadata and publication dates. `i.ytimg.com/vi/` serves thumbnails and `www.youtube-nocookie.com/embed/` serves playback. |
| `unpkg.com/leaflet@1.9.4/dist/`, `{s}.tile.opentopomap.org/{z}/{x}/{y}.png`, `tile.openstreetmap.org/{z}/{x}/{y}.png` | Browser loads Leaflet, terrain tiles and fallback street tiles. The Live tab embeds `flyxc.app` for pilot tracking. |
| Google Storage JSON API `storage.googleapis.com/storage/v1/b/gcp-public-data-arco-era5/o/{object}?alt=media` | Browser checks ERA5 Zarr metadata for Historic Weather link availability. This lookup does not train the XC model. |
| PostHog US `us-assets.i.posthog.com/static/array.js` and `us.i.posthog.com` | Pages-only [analytics](../src/analytics.js) loads the SDK and sends usage events including tab views, engagement time, model and day selections. No forecast depends on analytics. |

## Scheduled work and private data

| Owner | Schedule and API responsibilities |
|---|---|
| [Ridgecast Actions](../.github/workflows) | Pushes to main build Pages. Live updates are scheduled every five minutes and archive recovery every ten minutes. Jobs write the `data` branch through Git. Scheduling can slip. |
| [Public JSON](https://github.com/cjessett/ridgecast/tree/data) | Read `https://raw.githubusercontent.com/cjessett/ridgecast/data/{file}` with fallback to `./data/{file}`. Files are `wind-{site}.json`, `cams.json`, `video.json`, `report.json`, `flights.json` and `history-{year}.json`. The recent file indexes available archive years. |
| Cloud Scheduler and Cloud Run | Scheduler sends authenticated POST requests to `run.googleapis.com/v2/projects/{project}/locations/{region}/jobs/{job}:run`. The Ridgecast setup schedules `ridgecast-wn3` at 02:20, 08:20, 14:20 and 20:20 UTC. The separate `wn3pg-daily` job checks for new cycles every 30 minutes in season. |
| WeatherNext 3 | Both pipelines read authorized Zarr objects at `gs://weathernext_3_0_0_statistics/zarr/predictions.zarr` and/or `gs://weathernext_3_0_0_ensembles/zarr/predictions.zarr`. Ensemble access uses a billing project. The browser receives derived fields only. |
| NOAA HRRR and regional comparisons | `hrrrzarr.s3.amazonaws.com/sfc/{YYYYMMDD}/{YYYYMMDD}_12z_fcst.zarr/` supplies short-range features. `single-runs-api.open-meteo.com/v1/forecast` archives individual HRRR and RRFS runs for comparison. |
| [WN3-PG training](https://github.com/cjessett/WN3-PG/blob/work/sb-baseline/docs/retraining-runbook.md) | `wn3pg-monthly` runs **weekly**, Sunday 04:17 Pacific. It reads a pinned Ridgecast data revision and private issued forecasts. It evaluates updates separately by lead. New HRRR learning requires the updated jobs to be deployed. |
| Private storage and builds | Cloud Storage holds the private snapshot, forecast rows, model artifacts, publication markers and training state. Cloud Build builds images and Artifact Registry stores them. IAM controls job identities. Secret Manager supplies credentials and publish keys. The optional personal authorization flow uses `accounts.google.com/o/oauth2/v2/auth` and `oauth2.googleapis.com/token`. |
| [WN3-PG reporting](https://github.com/cjessett/WN3-PG/blob/main/docs/notifications.md) | GitHub Actions checks every three hours. GitHub OIDC and Google Workload Identity Federation exchange tokens via `POST sts.googleapis.com/v1/token`. Scoped Storage JSON API reads check receipts and published versions. GitHub CLI uses the Issues API to post aggregate updates. GitHub subscriptions handle emails. |

## Development and research interfaces

- [Local server](../src/server.js) supports GET and HEAD for `/api/{type}/{site}/{model}`. Types are `weather`, `report`, `video`, `cams` and `wind`. Defaults are `sb` and `blend`. Weather uses `?v=3` for cache versioning. These paths are local server routes. GitHub Pages serves static files.
- The [older Cloud Run soaring service](../automation/soaring/server.js) exposes `/forecast.json` and `/parcel.json` from a private Storage object. The Pages client uses Cloudflare for these feeds.
- Offline experiments use NOAA GRIB2 and index files at `noaa-hrrr-bdp-pds.s3.amazonaws.com/hrrr.{date}/conus/` and `noaa-rrfs-ops-pds.s3.amazonaws.com/rrfs.{date}/12/`, plus WeatherNext 2 range reads under `gs://weathernext/weathernext_2_0_0/zarr/`. These are separate from browser requests.

When adding an integration, update its endpoint, caller, access requirements, response fields and fallback here. Check [the client](../src/client.js), [snapshot collector](../scripts/live.mjs) and [publisher](../automation/job.py) when tracing a failed request.
