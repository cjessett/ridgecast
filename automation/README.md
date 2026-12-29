# Scheduled WeatherNext 3

[Architecture diagram and API reference](../docs/architecture.md) · [How automatic updates work](../docs/architecture.md#how-automatic-updates-work)

One private Google Cloud Run job updates a single forecast for all three sites. GitHub Pages never receives the export. Use this only for your approved private use under [Google’s terms](https://storage.googleapis.com/weathernext-public/terms-of-use.pdf).

## Santa Barbara XC feed

The separate WN3-PG job `wn3pg-daily` signs and sends XC summaries to `/publish-xc`. Ridgecast reads [xc.json](https://ridgecast-worker.cjessett.workers.dev/xc.json). The Worker accepts `hybrid` and `hrrrLaunch` only for D+0 and D+1. Both are optional integers. The client uses `hybrid` (0–100) for rating and percentile when present, otherwise the higher of `triangle100` and `free100`. The launch row uses `hrrrLaunch` (minutes after midnight Pacific) or the first WN3 launch estimate. Route ranks still determine flight type.

The 12 UTC configuration selects Route 30 today and Standard 30 tomorrow. A hybrid field by itself does not identify the model. Use the [WN3-PG runbook](https://github.com/cjessett/WN3-PG/blob/work/sb-baseline/docs/retraining-runbook.md#confirm-actual-selection) to confirm selection and inspect rollback. Publishing GitHub Pages does not update the Worker or Cloud Run jobs.

If the XC endpoint returns 503, check for a recent successful publication. The Worker requires a valid feed less than 30 hours old. If the forecast and parcel endpoints also fail, inspect both Cloud Run jobs for WeatherNext reader errors. For `invalid_grant`, follow the personal account steps below to renew the existing grant, then rerun both jobs. Never paste credentials into logs or issues.

## Personal account setup

Use this route if your personal Google account already has WeatherNext access. Skip steps 1 and 2 below. Cloud Run still has a worker identity for writing the private result. It uses your OAuth grant only for reading the source. The scope permits reading **all** Cloud Storage data available to your account. Use a dedicated project where you trust everyone able to access the secret, deploy code or impersonate the worker. Never send the JSON files, authorization code or token to anyone.

1. Select the dedicated billing-enabled project in [Cloud Shell](https://shell.cloud.google.com/). In the current Ridgecast checkout, run the following commands.

```sh
git pull --ff-only
gcloud config get-value project
bash automation/setup.sh prepare-personal
```

2. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), set up the consent screen, add the Cloud Storage read-only scope and create a **Desktop app** OAuth client solely for this reader. Use your approved Google account as a test user while testing. External apps in Testing normally have a seven-day refresh token lifetime for this scope. For unattended use, switch the audience to In production subject to Google's requirements, then authorize again. This status does not publish your data. See [Google OAuth token expiration](https://developers.google.com/identity/protocols/oauth2#expiration).
3. Download the Desktop client JSON to your Mac as `~/Downloads/wn-desktop.json`. Use a trusted local terminal with Python 3.10+, Git, a browser and the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install-sdk). Run these commands locally, substituting the project ID from step 1. In an existing local checkout use `git pull --ff-only` instead of cloning.

```sh
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
git clone --depth 1 https://github.com/cjessett/ridgecast.git
cd ridgecast
bash automation/authorize.sh ~/Downloads/wn-desktop.json
```

The first login is for managing Secret Manager with your local CLI. The script opens a second browser sign-in for the approved WeatherNext account using Google's desktop OAuth library. Confirm the project and read-only storage scope. The grant goes directly to Secret Manager through standard input. No application-default login or remote bootstrap is needed. Your Mac can be offline afterward.

4. Back in Cloud Shell choose **one** command. The surface option avoids paid profile reads. The profiles option adds winds aloft and estimated thermal tops and requires your personal account to have `serviceusage.services.use` on the billing-enabled project. Charges are possible.

```sh
bash automation/setup.sh personal-surface
# Or, to opt into Requester Pays
bash automation/setup.sh personal-profiles
```

The first execution must succeed before a new schedule is created. For the public lift rows, follow the public soaring estimates setup below. The desktop grant stays on the server. It never belongs in the browser. On changing modes, pause existing schedules before redeploying, then resume after the test.

Repeat authorization if revoked or expired. The worker reads the latest secret version at startup. Retire old versions in Secret Manager. To stop, pause the schedule, revoke the dedicated app in Google Account connections, and remove the secret and worker permission. Secret Manager usage may incur costs.

## 1. Create the automation identity

Create a [dedicated Google Cloud project](https://console.cloud.google.com/projectcreate), enable billing and select that project in [Cloud Shell](https://shell.cloud.google.com/). Use an account permitted to administer this project. Check the selected project before running the script.

```sh
git clone --depth 1 https://github.com/cjessett/ridgecast.git
cd ridgecast
gcloud config get-value project
bash automation/setup.sh prepare
```

This enables the required APIs and creates a worker and a scheduler identity without keys. It does not start a job. Submit the printed worker email to the [WeatherNext access form](https://docs.google.com/forms/d/e/1FAIpQLSeCf1JY8G78UDWzbm0ly9kJxfSjUIJT5WyMR_HiNqCm-IHIBg/viewform). Approval for your personal login does not cover this account.

## 2. Start after approval

In the same project and repository directory run **one** command. The first uses only surface statistics.

```sh
bash automation/setup.sh surface
```

To opt into Requester Pays ensemble reads for winds aloft and thermal estimates instead, run the following command. This may incur charges.

```sh
bash automation/setup.sh profiles
```

The script builds the container with Docker in Cloud Shell and uploads it to a dedicated Artifact Registry repository. It grants access to one private output bucket and gives the scheduler permission to invoke the job. Profiles also require the worker's Service Usage Consumer role. Run history appears under [Cloud Run jobs](https://console.cloud.google.com/run/jobs). Check that the first execution succeeded. The script creates the schedule only after this check. If changing mode on an existing deployment, pause its schedule first and resume it after testing.

## Usage and shutdown

- One scheduler entry requests runs at 02:20, 08:20, 14:20 and 20:20 UTC. The job skips duplicate cycles, publishes with a generation check and retains the previous file on failure. The app rejects forecasts 24 hours after model initialization.
- Four scheduled tasks daily, one CPU, 2 GiB, 600-second timeout and zero configured retries total at most 74,400 task CPU-seconds and 148,800 task GiB-seconds over 31 days at the timeout, excluding startup, manual executions and duplicate deliveries. Compute and the output bucket are in us-east1 alongside the ensemble data. No always-on server is required.
- Free allowances are shared per billing account. Small charges for Cloud Storage requests, Artifact Registry, logging or transfer remain possible. Set [billing alerts](https://console.cloud.google.com/billing/budgets) and check actual SKUs after the first run. Alerts do not cap spending. Remove unused container versions when updating. No billing account or budget is changed by the script.
- Run `bash automation/setup.sh pause` to stop scheduling or `bash automation/setup.sh resume` to restart. Pausing leaves stored data and images intact. To retire this setup, delete its scheduler entry, job, output bucket, container repository, OAuth client and two service accounts in the dedicated project. No project deletion is needed.
- Code updates to the Pages UI deploy through GitHub. To deploy changed worker code, pull main in Cloud Shell and repeat step 2. Existing deployments reuse the image when its build inputs are unchanged.

## If Cloud Shell cannot reach Artifact Registry

If the registry refuses connections from Cloud Shell, you can run the deployment on your Mac instead. Start Docker Desktop, open Terminal in the Ridgecast checkout and run the following with the same project used for authorization.

```sh
git pull --ff-only
gcloud config set project YOUR_PROJECT_ID
RIDGECAST_CLOUD_BUILD=0 bash automation/setup.sh personal-profiles
```

This builds a Linux AMD64 image even on Apple Silicon. It uses existing cloud resources and the grant in Secret Manager. The Mac is only needed during deployment. The profiles command opts into Requester Pays. Use personal-surface for surface statistics only.

The local setup reuses the worker image and tries the upload three times. If Docker reports a refused connection to us-east1-docker.pkg.dev, run the same setup command with the remote builder. For personal accounts with paid profiles enabled, use the following from the repository root.

```sh
RIDGECAST_CLOUD_BUILD=1 bash automation/setup.sh personal-profiles
```

This enables Cloud Build when the image is missing. It stages only the Dockerfile and two Python source files. Google builds and pushes the image in us-east1. Build time, staging storage and logs can incur costs. The Cloud Build identity needs permission to write to the Artifact Registry repository. An upload failure happens before the forecast job executes. No new sign-in is needed for a transport failure.

## Public soaring estimates

For the sunlight upgrade run both commands on the Mac with Colima running. A matching cached forecast only needs the extra statistics field. New cycles still use the existing billed profile reads.

```sh
cd ~/ridgecast
git pull --ff-only
bash automation/setup.sh personal-profiles
bash automation/soaring/deploy.sh
```

The deployment targets project wn3-forecast-518402 and checks the response from the fixed Cloud Run service URL. The reader identity has conditional read access to the existing snapshot object only. It receives no WeatherNext credential. The deployment leaves the scheduled job and private bucket access prevention in place. The service can scale to zero and caches only estimates for five minutes per instance. Browser requests never initiate a model download. Compute, storage, logs and traffic may still incur charges.

### Experimental lift estimates

- Santa Barbara uses [Skyport](https://www.bhgc.org/sites/) at 2,900 ft MSL (34.4809, −119.6848) for both rows. It shares the nearest 0.1° surface and 0.25° pressure cells with La Cumbre. Only the reference elevation changes. Ojai uses Nuthouse and Pine uses South launch. Grid temperatures receive no local terrain correction.
- We approximate convective depth D with the dry parcel rise to neutral buoyancy or condensation (125 m per °C of dewpoint spread), whichever occurs first. This proxy for mixed-layer depth can miss inversions and does not include moist ascent.
- The hourly downward solar energy divided by 3,600 gives mean W/m². We assume a fixed 25% becomes sensible heat H. The convective scale is the cube root of gHD/(ρ cp T), using standard pressure at the reference height and ideal gas density. The heat fraction is uncalibrated. Soil moisture, slope illumination and wind can change actual lift considerably.
- We simplify [Allen’s updraft model](https://ntrs.nasa.gov/citations/20060004052) with fixed core radius ratio q = 0.36. At fraction r of D, multiply the scale by 3 r^(1/3) (1 − 1.1 r)/(1 + q + q²). Peak core speed at r = 1/4.4 is gross strength in m/s. A circling pilot can experience much less.
- Top of usable lift is the upper crossing of 1.2 m/s, rounded to 100 ft MSL. Weak means no positive net climb in this model. Missing data give dashes. Only timestamps and the rounded estimates leave the service. Runs expire after 24 hours. Both estimates are experimental and excluded from medians. Do not use them for flight decisions.

Review the [WeatherNext terms](https://storage.googleapis.com/weathernext-public/terms-of-use.pdf) before deployment. This design assumes non-retrievable derived estimates qualify for publication. Google has not confirmed this individual use. A local IP database filters the Cloud Run forwarding chain and rejects unresolved locations, restricted countries and, conservatively, all of Ukraine and Russia because it cannot resolve disputed regions. IP location is approximate. Keep the database updated by updating the pinned package in automation/soaring and redeploying. Use direct Cloud Run ingress with its platform-provided forwarding header. Do not put a proxy in front that discards the original client address.

To disable the public service without stopping private updates, run `gcloud run services update ridgecast-soaring --project=wn3-forecast-518402 --region=us-east1 --invoker-iam-check`.

### Parcel test

The new worker requests one more upper-air variable (specific humidity) from the Requester Pays ensemble and direct solar radiation from statistics when available. This may increase charges. The browser only receives timestamps and rounded derived results through /parcel.json, under the same access rules as /forecast.json. Standard estimates remain available with older snapshots.

To opt in, start Colima on the configured Mac, then run the following from the repository.

```sh
git pull --ff-only
bash automation/setup.sh personal-profiles && bash automation/soaring/deploy.sh
```

An already cached run stays in place to avoid paying for a repeat download. WN3* can remain until the next successful new cycle. Confirm the parcel endpoint has non-null strengths once that cycle arrives. The service returns missing estimates for profiles without humidity. No historical WeatherNext runs are scheduled.

## Cloudflare cutover

Run from a clean main checkout on the Mac with Node 22+, Git push access to cjessett/ridgecast, Docker (Colima), Python 3 and gcloud configured for the existing job. Use the account that owns ridgecast-worker. The existing Worker deployment will be replaced. Confirm Workers Free is selected in the Cloudflare dashboard.

```sh
cd ~/ridgecast
git pull --ff-only
gcloud config set project wn3-forecast-518402
docker info >/dev/null 2>&1 || colima start
npx --yes wrangler@4.176.2 login
bash automation/cloudflare/migrate.sh
```

The script creates a dedicated signing secret in Google Secret Manager and deploys the same key as a Worker secret. Only the per-upload signature crosses the publication endpoint. A temporary owner-only secrets file is cleaned up on exit. The procedure redeploys the existing six-hour job, runs it once, then verifies the two feeds for all three sites. Existing Requester Pays settings still apply. The private snapshot stays in Google Cloud. A cached cycle can be published without an additional ensemble download.

The script commits only the client URL and attribution change, pushes it to main, waits for Pages and rechecks both feeds before turning on IAM checks and removing public invoker bindings from ridgecast-soaring. Finally it tests for anonymous denial. Do not run the legacy service deploy script after cutover. The Google service stays private for rollback. Old browser tabs may need a refresh.

If deployment succeeded but feed sync or Pages timed out, run `bash automation/cloudflare/migrate.sh --finish` from the updated clean main checkout. A failed git push requires resolving the git error and pushing the pending client commit first. Until anonymous denial is verified, treat the Google endpoints as public. For later Worker-only changes run `npx --yes wrangler@4.176.2 deploy --config automation/cloudflare/wrangler.jsonc` using the existing secret.

The public Worker checks Cloudflare country metadata before every read, including cache hits. Unknown and restricted locations fail closed. Per-IP throttling is 30 requests per minute per Cloudflare location and is approximate. KV reads have a 60-second cache and validated snapshots can be held in an isolate for 30 minutes. Both feeds share a key, expire 24 hours after model initialization and never proxy to Google on a miss. Public demand can exhaust Workers Free quotas. The scheduled job, storage, images and secrets can still incur Google charges.

## Live wind and video

Run `bash automation/cloudflare/deploy-weather.sh` from the Ridgecast root on a machine with Node 22+ and a browser for Wrangler login. This deploys the existing `ridgecast-worker` using its configured account, KV and rate limits. No new secrets, Google Cloud jobs or scheduled imports are required.

The script checks the two live routes and the shared weather cache after deployment. Run `node automation/cloudflare/verify-live.mjs` to repeat only the station and video checks. It verifies browser access, generation times, at least one recent wind observation and a dated YouTube upload.

The Pages client uses the previous service only on HTTP 404 during the rollout. Once the new paths are deployed, a source outage uses the existing snapshot and regional fallbacks. Keep the previous service available until verification passes and older open tabs have refreshed.
