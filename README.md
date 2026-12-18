# Ridgecast

Paragliding weather for the Santa Barbara front range, Ojai and Pine Mountain. This is a self-contained Cloudflare Worker with a responsive HTML client and no package dependencies. Use Node 22 or newer.

Hourly opens at 8 AM through 6 PM Pacific with a full-day toggle. Forecast opens on model medians at 3,000 ft (5,000 ft for Pine). Each day shows 9 AM, noon and 3 PM. The wind altitude selector controls speed and direction. Gusts (10 m), temperatures (2 m) and estimated thermal tops always use the launch forecast. Use the arrows on Overview and Forecast to move by one day.

## Run and check

```sh
npm run dev
npm test
npm run build
npm run validate
```

Local development serves http://localhost:3000. Reload the page after editing. The bundle script creates worker/index.js from src and the build script copies that module into dist/server. Both outputs are generated. Make edits in src.

## GitHub and Cloudflare

Push to main to test and deploy. Same-repository pull requests run checks and upload preview versions after the initial deployment. Forks run checks only.

Set up a workers.dev subdomain and add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in GitHub Actions repository secrets. Use an account-scoped Edit Cloudflare Workers token. Keep credentials out of the repository. Run the Ridgecast workflow on main after adding the secrets. Check the Actions summary for the deployment URL. Cloudflare deployments and preview URLs are public by default. The private ChatGPT site is an independent deployment.

## Data and interpretation

- Times use America/Los_Angeles. Wind speeds default to mph and can be toggled to knots. Compass labels are directions of origin. Arrows point downwind. Amber starts at 12 mph and coral at 20 mph. The colors only show relative speed.
- Open-Meteo best match supplies the seven-day and hourly forecasts. Model comparison requests ncep_rrfs_conus, ncep_hrrr_conus, ecmwf_ifs025 and ncep_gfs_global independently. Availability is limited by each forecast horizon. The timestamps are valid times and the fetched label is retrieval time. Relative ages update every 30 seconds. The provider may interpolate to hourly resolution.
- Surface is 10 m above model ground. The pressure-level winds are interpolated as vectors using model geopotential heights, with a surface anchor when needed. No extrapolation is made above the available column. Pine uses 8,000 ft as an estimate near the 750 hPa level above 6,500 ft. The actual height of each pressure surface varies. A dash indicates unavailable data.
- The lower wind samples use the Santa Barbara foothills for 3,000 ft and the Piedra Blanca area for 5,000 and 6,500 ft at Pine. These readings represent a different air column. Higher readings and surface winds use La Cumbre Peak, Nuthouse or Pine Mountain south launch. Approximate forecast points in src/weather.js are not navigation waypoints. Ridge and valley microclimates are unresolved by coarse models.
- The NWS Los Angeles/Oxnard AFDLOX bulletin comes via Iowa Environmental Mesonet with NWS fallbacks. The summary uses the official key messages when provided, otherwise sentences from the synopsis. California Weather Watch uses the YouTube Atom feed and an uploads playlist fallback. Some browsers or video owners restrict playback.
- In the comparison tables, medians use only available values. Directions wrap through north. Wind direction is marked variable if no unique common semicircle exists. Dry thermal tops are estimated from the first neutral-buoyancy crossing of a parcel lifted from the forecast point at 9.8°C/km. The parcel starts at the hourly two-meter temperature. The estimate is capped at an approximate condensation height of 125 m per °C of dew point spread. A stable first level counts as zero rise in the median. Cloud processes, local slope heating and wind effects are not resolved. This is an independent estimate, not a Windy product.
- The live map merges [SB Live Lapse](https://sb-live-lapse.com/) with regional stations by station ID. MesoWest station metadata locates the chart stations. The featured La Cumbre station 783SE is [WindAlert SCE-3456](https://windalert.com/spot/635097). Via Gaitero (SE425) and Santa Ynez Crest (782SE) use MesoWest observations. Each of the six matching WindAlert stations links to its spot page. Additional observations come from Iowa Environmental Mesonet's LOX network with NOAA Aviation Weather Center METAR fallback. A Synoptic Data token can optionally be configured as a Worker secret named SYNOPTIC_TOKEN subject to your plan's display terms. WindAlert is linked separately. Station times appear in Pacific time. Reports older than three hours are omitted. The live view refreshes every two minutes.
- ALERTCalifornia | UC San Diego supplies nearby camera frames through its public camera list. TV Hill 1 is the default view. Camera 2749 opens in the official console. Camera timestamps and map coverage vary. Map tiles by OpenTopoMap with OpenStreetMap and SRTM data. flyXC runs in its own embedded page. Updraft opens separately.
- Edge cache lifetimes are 20 minutes for model data, 10 minutes for the discussion, 30 minutes for video metadata, 2 minutes for observations and 1 minute for camera metadata. Manual refresh rechecks the server and can reuse cached data.
- Review [Open-Meteo terms](https://open-meteo.com/en/terms), [ALERTCalifornia](https://alertcalifornia.org/images-and-video/) and [OpenTopoMap](https://opentopomap.org/) before commercial or high-volume use. Open-Meteo's free endpoint is for noncommercial use. Treat this site as an aid for planning only.
