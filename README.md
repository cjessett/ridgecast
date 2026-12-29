# Ridgecast

[Architecture diagram and API reference](docs/architecture.md) · [How automatic updates work](docs/architecture.md#how-automatic-updates-work) · [Scheduled jobs](automation/README.md)

Paragliding weather for the Santa Barbara front range, Ojai and Pine Mountain. Production uses GitHub Pages. Local development runs the same client with the live API. Use Node 22 or newer and Python 3.11+.

Hourly opens at 8 AM through 6 PM Pacific with a full-day toggle. Forecast opens on model medians at 3,000 ft (5,000 ft for Pine). Each day shows 9 AM, noon and 3 PM. The wind altitude selector controls speed and direction. Gusts (10 m), temperatures (2 m) and estimated thermal tops always use the launch forecast. Use the arrows on Overview and Forecast to move by one day.

## Santa Barbara XC potential

During October–May the Overview and forecast tables show one experimental XC rating per date. Switching weather tabs does not retrain or change that rating. The 12 UTC forecast uses an equal blend of WeatherNext 3 and HRRR scores for the first two days when available.

| Forecast | HRRR contribution |
|---|---|
| Today | 30 similar days with extra weight on winds and lapse rates along the route |
| Tomorrow | 30 similar days using standard feature scaling |
| Days 2–7 | WN3 alone |

A 90th percentile score ranks in the top 10% of reference forecasts. It is not a 90% probability of flying 100 km. Poor is below 50, Marginal is 50–74, Good is 75–89 and Excellent starts at 90. WN3 estimates flight type and direction. A separate HRRR model estimates early launch time for the first two days, with WN3 as fallback. The time describes past pilot behavior and cannot establish safe launch conditions.

[Forecast methodology](https://github.com/cjessett/WN3-PG/blob/work/sb-baseline/docs/how-it-works.md) · [Worker and feed operations](automation/README.md#santa-barbara-xc-feed) · [Weekly reports](https://github.com/cjessett/WN3-PG/issues/2)

## Run and check

```sh
npm run dev
npm test
npm run build
npm run validate
```

Local development serves http://localhost:3000. Reload the page after editing. The bundle script creates worker/index.js from src and the build script copies that module into dist/server. Both outputs are generated. Make edits in src.

## GitHub Pages

Three workflows run from main. The Actions tab provides a manual trigger for each.

- Ridgecast Pages tests and deploys app changes. Pull requests run checks only. The deploy job packages a backup snapshot of the data branch.
- Refresh live data requests an update every five minutes, starting at minute 2. It collects observations and metadata, rechecks the last seven Pacific days, moves expired days into annual files and commits public JSON to the data branch.
- Backfill flight archive starts a continuous Node import on changes to the importer, on manual dispatch and as a recovery check every ten minutes. No cron event is needed between batches. It publishes after up to three months or eight fallback days, then resumes at the next missing date until October 2006. After three hours it exits and can resume on the next run. Once complete, subsequent runs skip XContest. A separate concurrency group allows live updates throughout the import. If both writers publish simultaneously the second one merges the latest week, feeds, video links and annual records before retrying a fast-forward push.

The importer can also run without Actions in a fresh clone with push access to the data branch. Use a secret manager to set XCONTEST_KEY in the environment. Only run one backfill writer at a time. Disable the archive workflow before switching hosts. Use Node 22+, Bash and Git.

```sh
GITHUB_OUTPUT=/dev/null bash scripts/data-checkout.sh
node scripts/backfill.mjs
```

Progress is stored in flights.json under archive.next and archive.first. Requests are sequential with a three-second delay. HTTP 401, 403, 429 and API refusals pause XContest requests for 12 hours. A transient archive failure triggers a one-hour pause. The script publishes the cooldown before exiting. It never marks an incomplete month as empty.

GitHub can delay or skip scheduled events. Inspect Actions logs and actual observation timestamps. The browser reads the data branch directly with the bundled Pages JSON as a fallback. The Live tab checks [Ridgecast Wind](https://ridgecast-worker.cjessett.workers.dev/stations.json) and Iowa Environmental Mesonet directly every two minutes and on manual refresh, independently of the GitHub Actions schedule. The public wind endpoint runs on the Ridgecast Cloudflare Worker and caches public MesoWest and SB Live Lapse reports for 90 seconds. It is deployed separately from Pages. No credentials or flight data are sent to it. The map compares those feeds with the GitHub snapshot and prior readings by station ID and observation time. It keeps wind speed, gust and direction together, timestamps temperature separately, fades markers after 30 minutes and drops readings after three hours. Manual refresh does not dispatch a GitHub workflow. The Worker caches Open-Meteo forecasts. The browser can also request them directly. GitHub Actions collects NOAA MADIS observations, regional fallback feeds, the NWS discussion, ALERTCalifornia camera metadata and YouTube metadata. Camera images load directly. If the video feed is unavailable the player uses the channel uploads playlist.

MADIS uses a 59-minute window, extended to 120 minutes for Montecito and San Marcos Pass. Observations are compared by timestamp with backup readings. The public wind feed checks 25 stations regardless of map settings. The eight new default stations are AV377, 784SE, 762SE, 895SE, 422SE, SE422, 686SE and SE244. Extra foothills adds seven more markers and saves this choice locally. Station metadata in src/wind.js is also used by the GitHub fallback, which queries MesoWest directly. Keep the separately deployed wind service in sync when changing station IDs.

## Data and interpretation

- Times use America/Los_Angeles. Wind speeds default to mph and can be toggled to knots. Compass labels are directions of origin. Arrows point downwind. Amber starts at 12 mph and coral at 20 mph. The colors only show relative speed.
- Open-Meteo best match supplies the seven-day and hourly forecasts. Model comparison requests ncep_rrfs_conus, ncep_hrrr_conus, ecmwf_ifs025 and ncep_gfs_global independently. ECMWF and GFS are requested for 15 days. WeatherNext lift estimates cover up to seven days. The timestamps are valid times and the fetched label is retrieval time. Relative ages update every 30 seconds. The provider may interpolate to hourly resolution.
- Surface is 10 m above model ground. The pressure-level winds are interpolated as vectors using model geopotential heights, with a surface anchor when needed. No extrapolation is made above the available column. Pine uses 8,000 ft as an estimate near the 750 hPa level above 6,500 ft. The actual height of each pressure surface varies. A dash indicates unavailable data.
- The lower wind samples use the Santa Barbara foothills for 3,000 ft and the Piedra Blanca area for 5,000 and 6,500 ft at Pine. These readings represent a different air column. Higher readings and surface winds use La Cumbre Peak, Nuthouse or Pine Mountain south launch. Approximate forecast points in src/weather.js are not navigation waypoints. Ridge and valley microclimates are unresolved by coarse models.
- The browser and Worker use NWS for the Los Angeles/Oxnard AFDLOX bulletin. The backup snapshot tries Iowa Environmental Mesonet first. The summary uses the official key messages when provided, otherwise sentences from the synopsis. Overview and Flights compare the California Weather Watch upload's publication date with today in America/Los_Angeles. If the GitHub snapshot and any video already loaded are missing or out of date, the browser asks [the video endpoint](https://ridgecast-worker.cjessett.workers.dev/video.json) for the channel's YouTube Atom feed. That endpoint shares the Ridgecast Worker deployment and caches responses for 90 seconds. Until a newer upload appears the site keeps the latest dated video. With no usable metadata it embeds the uploads playlist. Some browsers or video owners restrict playback.
- In the comparison tables, medians use only available values. Directions wrap through north. Wind direction is marked variable if no unique common semicircle exists. Dry thermal tops are estimated from the first neutral-buoyancy crossing of a parcel lifted from the forecast point at 9.8°C/km. The parcel starts at the hourly two-meter temperature. The estimate is capped at an approximate condensation height of 125 m per °C of dew point spread. Cloud processes, local slope heating and wind effects are not resolved. This is an independent estimate, not a Windy product.
- Backup processing merges [SB Live Lapse](https://sb-live-lapse.com/) with regional stations by station ID. MesoWest station metadata locates the chart stations. The featured La Cumbre station 783SE is [WindAlert SCE-3456](https://windalert.com/spot/635097). Via Gaitero (SE425) and Santa Ynez Crest (782SE) use MesoWest observations. Each of the six matching WindAlert stations links to its spot page. Additional observations come from Iowa Environmental Mesonet's LOX network with NOAA Aviation Weather Center METAR fallback. A Synoptic Data token can optionally be configured as a Worker secret named SYNOPTIC_TOKEN subject to your plan's display terms. WindAlert is linked separately. Station times appear in Pacific time. Reports older than three hours are omitted. The live view checks for newer snapshots every two minutes.
- ALERTCalifornia | UC San Diego supplies nearby camera frames through its public camera list. TV Hill 1 is the default view. Camera 2749 opens in the official console. Camera timestamps and map coverage vary. Map tiles by OpenTopoMap with OpenStreetMap and SRTM data. flyXC runs in its own embedded page. Updraft opens separately.
- Local API cache lifetimes are 20 minutes for model data, 10 minutes for the discussion, 30 minutes for video metadata, 2 minutes for observations and 1 minute for camera metadata. Manual refresh rechecks the server and can reuse cached data.
- Review [Open-Meteo terms](https://open-meteo.com/en/terms), [ALERTCalifornia](https://alertcalifornia.org/images-and-video/) and [OpenTopoMap](https://opentopomap.org/) before commercial or high-volume use. Open-Meteo's free endpoint is for noncommercial use. Treat this site as an aid for planning only.

## Recent flights

Flights provides seven days of XContest flights with a dated Updraft forecast link for each day, with day and week views. For optional imports, configure a permitted XCONTEST_KEY in GitHub Actions repository secrets. The server-side job uses the XContest US daily paragliding list, filters by the XContest hotspot IDs for EJ Bowl, VOR, Skyport and Nuthouse, using exact takeoff names only when an ID is absent and publishes only public matching records. The key stays out of the site. Every live refresh checks all seven days unless an upstream pause applies. Open Flights tabs poll the published snapshot every five minutes. Cached days are retained on failure. Rate limits or access denials trigger a 12-hour pause. Missing imports are distinct from completed days with no matches.

Flight History links to the first California Weather Watch upload published on each Pacific calendar day. The data branch stores the video ID and publication timestamp in `flights.json` under `archive.videos[date]`. The initial backfill used publication timestamps from the channel's public uploads playlist (UUxP03_yX4c3bls54jfCz-_w). Each live refresh merges the latest Atom feed with the saved entries, keeping the earliest timestamp for each date. If a date has no match, Flight History offers a channel search. Recent flights can still show the previous day's video with a label. Overview uses the latest upload.

Flight history loads one calendar year at a time from the Pages archive. Each site request includes an explicit month with both date bounds because unbounded XContest queries can return just the 50 highest scores. A month is recorded only after all four sites and their result pages pass validation. The importer falls back to individual days if a monthly response fails validation. The data branch stores the archive, weekly index and video dates. The old Actions cache is read only during initial migration.


## WeatherNext 3

**Forecast** ends each comparison table with two experimental WeatherNext 3 estimates. Top of usable lift is the upper crossing of 1.2 m/s sink in ft MSL. Thermal strength is peak gross core velocity in m/s. Neither enters the thermal-top median. Santa Barbara uses Skyport at 2,900 ft for these rows. See the [assumptions and deployment steps](automation/README.md#public-soaring-estimates).

Private forecast exports stay separate from the website. Keep them private under the [real-time data terms](https://storage.googleapis.com/weathernext-public/terms-of-use.pdf).

- By default only the [statistics store](https://developers.google.com/weathernext/guides/gcs) is read. It supplies mean 10 m wind speed and direction and mean 2 m temperatures at the nearest launch and town/LZ grid points. They use model terrain without elevation correction. Nearby locations can share a cell.
- For **paid** pressure levels check `include_profiles` and enter a billing-enabled Google Cloud project ID with Service Usage permission. The ensemble store uses Requester Pays. Costs depend on the underlying chunks read, even for a small export. The exporter averages 64 members at each pressure level and linearly interpolates six-hour profiles to 9 AM, noon and 3 PM Pacific. Ridgecast derives winds at selected MSL heights and estimates thermal tops from the mean profile. Coarse terrain, model levels below terrain and the spacing between levels limit accuracy.
- Both modes use the latest processed 360-hour initialization common to the selected groups. No gusts are supplied. Use this experimental guidance alongside official forecasts and observations.

### Local export instead of Colab

Use Python 3.11+ in a virtual environment and sign in with the approved account.

```sh
python -m pip install 'xarray>=2025.9' 'zarr>=3.1.3,<4' 'obstore>=0.12,<0.13' google-auth requests
gcloud auth application-default login
python scripts/weathernext.py
```

Only add `--billing-project PROJECT_ID` to opt into paid reads. For offline verification run `python -m unittest discover -s test -p test_weathernext.py`. When editing the exporter, keep the notebook definition cell in sync with the Python source above its CLI entry point.

For automatic updates using a private bucket, see [scheduled WeatherNext setup](automation/README.md).

### Local lift comparison

HRRR, RRFS, ECMWF and GFS each average available Skyport, EJ Bowl and La Cumbre parcel results for Santa Barbara. Ojai and Pine use their own launch points. The lift median uses each model average and the separate WeatherNext estimate once per variable and period. Weak lift contributes the source elevation. ECMWF and GFS dry tops are excluded.

Run the replay from the repository root with Python 3.12 and Node 22+. Keep the EJ CSV outside the repository. The script reads daily flight maxima locally and requests weather by date. It never uploads the CSV or stores raw WeatherNext data.

```sh
bash scripts/replay.sh ~/Downloads/EJ.csv
```

The default uses public [HRRR Zarr](https://mesowest.utah.edu/html/hrrr/) data at grid index (226, 462) near Skyport. It evaluates noon depth, noon minus 9 AM depth and the highest of 9 AM, noon and 3 PM. The 12 UTC cycle is used in both winter and summer. The archive and live rolling forecast may select different cycles. Days with missing HRRR samples are excluded. Scores measure how well a metric ranks flights reaching 5,000 ft MSL or a logged maximum lift of 4 m/s. AUC of 0.5 is chance. These are exploratory comparisons on days flown. The CSV cannot establish sustained core strength or a local ceiling. The 2025 onward split was previously inspected and is not an untouched test set.

For the optional private comparison, authenticate locally with the approved personal Google account using Application Default Credentials. Cloud Run's grant does not automatically authenticate a laptop. The following command opts into **Requester Pays** ensemble reads. Limit counts attempted dates, not bytes or dollars. Start with one date to test access. Increase the limit only after checking billing. No Google archive reads are scheduled.

```sh
gcloud auth application-default login
bash scripts/replay.sh ~/Downloads/EJ.csv --billing-project wn3-forecast-518402 --limit 1
```

The private comparison uses the canonical WeatherNext stores from 2024 onward. It compares the current noon estimates with a candidate substituting HRRR depth for dry parcel rise, holding sunlight, source elevation, core profile and sink fixed. The candidate deliberately tests depth alone and may extend above condensation. It is never served to pilots. Only complete matched days enter the comparison. One date cannot produce a meaningful AUC. Check scores on both time periods and collect independent IGC climbs before considering production changes.

### Experimental parcel comparison

The forecast table uses the standard WeatherNext 3 estimate. HRRR, RRFS, ECMWF and GFS use their independent parcel calculations.

[Windy’s article](https://www.windy.com/articles/43897) motivates the experiment. The implementation is independent. It uses a dry entraining plume with potential temperature and specific humidity mixed toward the surrounding sounding. Height increments are at most 10 m. Interpolation cannot resolve inversions missing from the original sounding. Each step integrates virtual-temperature buoyancy minus drag against vertical kinetic energy. Once climb exceeds 1.2 m/s, the first downward crossing ends usable lift. Saturation ends dry ascent. A stopped parcel cannot restart higher up. An unresolved upper crossing is missing. Peak speed is gross vertical air speed. CCL, convective temperature and bulk vector shear are diagnostics only. There is no calibrated shear penalty or in-cloud climb forecast.

Uncalibrated assumptions include 25% conversion of solar energy, 10% source area, at most 3 K source excess, 0.0008/m mixing and 0.003/m energy loss. The HRRR test ramps up mixing and drag near the boundary-layer edge. HRRR uses slope-adjusted irradiance. WeatherNext uses direct and total radiation with mid-hour solar geometry, isotropic diffuse radiation and standard pressure at the source. Missing direct radiation falls back to horizontal irradiance. Terrain shadow and local convergence are unresolved. These estimates are experimental and unsuitable for flight decisions.

For private validation, the optional Google replay also compares parcel top and strength. A recorded flight maximum only establishes a height reached along a route. A pilot may leave lift early. Logged instantaneous peaks do not measure sustained climbing or gross updraft. Keep other pilots’ reports separate unless position, time and altitude reference are known. Evaluate additional days before changing defaults. See [Cloud deployment](automation/README.md#parcel-test).

For the signed Cloudflare publication and Google IAM cutover, see [Cloudflare cutover](automation/README.md#cloudflare-cutover).
