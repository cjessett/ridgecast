#!/usr/bin/env bash
# Run from a Mac with Docker Desktop and gcloud, or from Google Cloud Shell in a dedicated, billing-enabled Google Cloud project.
set -euo pipefail
cd "$(dirname "$0")"
project=$(gcloud config get-value project 2>/dev/null)
[[ "$project" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || { echo 'Select your project with gcloud config set project first.'; exit 1; }
region=us-east1
name=ridgecast-wn3
worker="$name@$project.iam.gserviceaccount.com"
scheduler="ridgecast-timer@$project.iam.gserviceaccount.com"
bucket="$project-ridgecast-wn3"
job=(--project="$project" --region="$region")
timer=(--project="$project" --location="$region")
echo "Using $project in $region"
case "${1:-}" in
 prepare|prepare-personal)
  gcloud services enable iam.googleapis.com run.googleapis.com artifactregistry.googleapis.com cloudscheduler.googleapis.com storage.googleapis.com serviceusage.googleapis.com --project="$project"
  for id in "$name" ridgecast-timer; do
    gcloud iam service-accounts describe "$id@$project.iam.gserviceaccount.com" --project="$project" >/dev/null 2>&1 ||
      gcloud iam service-accounts create "$id" --project="$project"
  done
  if [[ "$1" == prepare-personal ]]; then
    gcloud services enable secretmanager.googleapis.com --project="$project"
    gcloud secrets describe ridgecast-weather-reader --project="$project" >/dev/null 2>&1 ||
      gcloud secrets create ridgecast-weather-reader --project="$project" --replication-policy=user-managed --locations="$region"
    gcloud secrets add-iam-policy-binding ridgecast-weather-reader --project="$project" --member="serviceAccount:$worker" --role=roles/secretmanager.secretAccessor >/dev/null
    echo 'Use automation/authorize.sh with your dedicated desktop OAuth client. No service account approval required.'
    exit 0
  fi
  echo "Request WeatherNext access for $worker"
  echo 'https://docs.google.com/forms/d/e/1FAIpQLSeCf1JY8G78UDWzbm0ly9kJxfSjUIJT5WyMR_HiNqCm-IHIBg/viewform'
  echo 'No forecast job started. After approval, run setup.sh surface or setup.sh profiles.'
  ;;
 surface|profiles|personal-surface|personal-profiles)
  gcloud iam service-accounts describe "$worker" --project="$project" >/dev/null
  number=$(gcloud projects describe "$project" --format='value(projectNumber)')
  if ! gcloud storage buckets describe "gs://$bucket" >/dev/null 2>&1; then
    gcloud storage buckets create "gs://$bucket" --project="$project" --location="$region" --uniform-bucket-level-access --public-access-prevention --soft-delete-duration=0
  fi
  gcloud storage buckets describe "gs://$bucket" --raw --format=json | python3 -c '
import json,sys
b=json.load(sys.stdin)
assert str(b["projectNumber"])==sys.argv[1] and b["location"].lower()=="us-east1"
assert b["iamConfiguration"]["publicAccessPrevention"]=="enforced"
assert b["iamConfiguration"]["uniformBucketLevelAccess"]["enabled"]
' "$number"
  gcloud storage buckets add-iam-policy-binding "gs://$bucket" --member="serviceAccount:$worker" --role=roles/storage.objectUser >/dev/null
  env="OUTPUT_BUCKET=$bucket"
  secrets=(--clear-secrets)
  if [[ "$1" == personal-* ]]; then
    gcloud secrets versions describe latest --secret=ridgecast-weather-reader --project="$project" >/dev/null
    env+=",WN_USER_GRANT=/secrets/reader/grant.json"
    secrets=(--set-secrets=/secrets/reader/grant.json=ridgecast-weather-reader:latest)
  fi
  if [[ "$1" == *profiles ]]; then
    echo 'Enabling Requester Pays for pressure profiles. Free allowances are shared and overages are possible.'
    if [[ "$1" == profiles ]]; then
      gcloud projects add-iam-policy-binding "$project" --member="serviceAccount:$worker" --role=roles/serviceusage.serviceUsageConsumer --condition=None >/dev/null
    fi
    env+=",PROFILE_PROJECT=$project"
  fi
  repo="$region-docker.pkg.dev/$project/$name"
  gcloud artifacts repositories describe "$name" "${timer[@]}" >/dev/null 2>&1 ||
    gcloud artifacts repositories create "$name" "${timer[@]}" --repository-format=docker
  # Both builders get only the three worker files, never the checkout or credentials.
  dir=$(mktemp -d)
  trap 'rm -rf "$dir"' EXIT
  cp Dockerfile job.py ../scripts/weathernext.py "$dir/"
  tag=$(cat "$dir/Dockerfile" "$dir/job.py" "$dir/weathernext.py" |
    python3 -c 'import hashlib,sys; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest()[:16])')
  image="$repo/exporter:$tag"
  if ! gcloud artifacts docker images describe "$image" >/dev/null 2>&1; then
    if [[ "${RIDGECAST_CLOUD_BUILD:-0}" == 1 ]]; then
      gcloud services enable cloudbuild.googleapis.com --project="$project"
      gcloud builds submit "$dir" "${job[@]}" --tag="$image" --timeout=600s
    else
      docker info >/dev/null 2>&1 || { echo "Start Docker Desktop or your Docker engine and retry." >&2; exit 1; }
      if [[ "$(docker context show 2>/dev/null || true)" == colima* ]] && ! command -v docker-credential-desktop >/dev/null; then
        # Preserve the active socket and plugins, without inheriting Desktop's keychain.
        original=${DOCKER_CONFIG:-"$HOME/.docker"}
        socket=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
        [[ "$socket" == unix://* ]] || { echo 'Expected a local Colima socket.' >&2; exit 1; }
        config=$(mktemp -d)
        trap 'rm -rf "$dir" "$config"' EXIT
        if [[ -d "$original/cli-plugins" ]]; then ln -s "$original/cli-plugins" "$config/cli-plugins"; fi
        python3 - "$original/config.json" "$region-docker.pkg.dev" > "$config/config.json" <<'PYTHON'
import json, sys
from pathlib import Path
path = Path(sys.argv[1])
plugins = json.loads(path.read_text()).get("cliPluginsExtraDirs", []) if path.exists() else []
print(json.dumps({"cliPluginsExtraDirs": plugins, "credHelpers": {sys.argv[2]: "gcloud"}}))
PYTHON
        unset DOCKER_CONTEXT
        export DOCKER_CONFIG="$config" DOCKER_HOST="$socket"
        echo 'Using temporary Colima settings and the Google registry helper.'
      else
        gcloud auth configure-docker "$region-docker.pkg.dev" --quiet
      fi
      platform=$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image" 2>/dev/null || true)
      if [[ "$platform" != linux/amd64 ]]; then
        docker build --platform linux/amd64 -t "$image" "$dir"
      fi
      for delay in 0 5 15; do
        sleep "$delay"
        if docker push "$image"; then break; fi
        if [[ "$delay" == 15 ]]; then
          echo "Upload failed. For a remote build, run RIDGECAST_CLOUD_BUILD=1 bash automation/setup.sh $1" >&2
          exit 1
        fi
      done
    fi
  fi
  gcloud run jobs deploy "$name" "${job[@]}" --image="$image" --service-account="$worker" --set-env-vars="$env" "${secrets[@]}" --cpu=1 --memory=2Gi --tasks=1 --parallelism=1 --task-timeout=600s --max-retries=0 --quiet
  gcloud run jobs execute "$name" "${job[@]}" --wait
  gcloud run jobs add-iam-policy-binding "$name" "${job[@]}" --member="serviceAccount:$scheduler" --role=roles/run.invoker >/dev/null
  verb=create
  if gcloud scheduler jobs describe "$name" "${timer[@]}" >/dev/null 2>&1; then verb=update; fi
  gcloud scheduler jobs "$verb" http "$name" "${timer[@]}" --schedule='20 2,8,14,20 * * *' --time-zone=Etc/UTC --http-method=POST --uri="https://run.googleapis.com/v2/projects/$project/locations/$region/jobs/$name:run" --oauth-service-account-email="$scheduler" --max-retry-attempts=0
  echo "Private forecast ready in $bucket. Connect project $project from the Forecast tab."
  ;;
 pause|resume) gcloud scheduler jobs "$1" "$name" "${timer[@]}" ;;
 *) echo 'Choose prepare, prepare-personal, surface, profiles, personal-surface, personal-profiles, pause or resume.'; exit 2 ;;
esac
