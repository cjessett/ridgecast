# Scheduled WeatherNext 3

One private Google Cloud Run job updates a single forecast for all three sites. GitHub Pages never receives the export. Use this only for your approved private use under [Google’s terms](https://storage.googleapis.com/weathernext-public/terms-of-use.pdf).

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

The first execution must succeed before a new schedule is created. For browser sync follow step 3 below with a separate **Web application** client. The desktop grant stays on the server. It never belongs in the browser. On changing modes, pause existing schedules before redeploying, then resume after the test.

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

## 3. Connect the browser

In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure your consent screen, add your account as a test user if using external testing, and enable the Cloud Storage read-only scope `https://www.googleapis.com/auth/devstorage.read_only`. Create a **Web application** client with the authorized JavaScript origin `https://cjessett.github.io`. Only the client ID is needed. Keep client secrets out of the browser and repository.

Open [Forecast](https://cjessett.github.io/ridgecast/#forecast), expand Private forecast options and then Private Google Cloud sync. Enter the project ID and web client ID. Sign in with an account that can read the output bucket. The read-only scope covers all Cloud Storage data accessible to the signed-in account. To minimize access, use a separate viewer account with only Storage Object Viewer on this bucket. Use the file import option if you prefer not to grant this scope.

During a signed-in session the Forecast tab checks the small private file on load and refresh, including the existing 20-minute refresh while visible. The browser saves public IDs locally and the forecast in session storage. Access tokens live only in memory. Sign in again after a page reload or token expiry. Disconnect clears the local settings and forecast. To revoke consent use [Google Account connections](https://myaccount.google.com/connections). Cloud scheduling continues independently.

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

After a successful personal-profiles run, deploy the separate public service once from the Mac with Colima running.

```sh
cd ~/ridgecast
git pull --ff-only
bash automation/soaring/deploy.sh
```

The deployment targets project wn3-forecast-518402 and checks the response from the fixed Cloud Run service URL. The reader identity has conditional read access to the existing snapshot object only. It receives no WeatherNext credential. The deployment leaves the scheduled job and private bucket access prevention in place. The service can scale to zero and caches only estimates for five minutes per instance. Browser requests never initiate a model download. Compute, storage, logs and traffic may still incur charges.

At each launch the service estimates the lifting condensation level from 2 m temperature and dew point using 125 m per °C of spread. This is a potential convective cloud base, not a measured ceiling or a prediction that clouds form. The thermal estimate follows Ridgecast’s dry parcel calculation capped at condensation. It returns only the run time, forecast times and these estimates rounded to 100 ft MSL. Stable means zero modeled rise. Missing results remain blank dashes. Only the top contributes to the public top median. Runs expire 24 hours after initialization. Do not use these experimental estimates for flight decisions.

Review the [WeatherNext terms](https://storage.googleapis.com/weathernext-public/terms-of-use.pdf) before deployment. This design assumes non-retrievable derived estimates qualify for publication. Google has not confirmed this individual use. A local IP database filters the Cloud Run forwarding chain and rejects unresolved locations, restricted countries and, conservatively, all of Ukraine and Russia because it cannot resolve disputed regions. IP location is approximate. Keep the database updated by updating the pinned package in automation/soaring and redeploying. Use direct Cloud Run ingress with its platform-provided forwarding header. Do not put a proxy in front that discards the original client address.

To disable the public service without stopping private updates, run `gcloud run services update ridgecast-soaring --project=wn3-forecast-518402 --region=us-east1 --invoker-iam-check`.
