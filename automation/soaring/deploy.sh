#!/usr/bin/env bash
# Deploy only the derived view. Never change the job, its secrets or the bucket's public access.
set -euo pipefail
if grep -q 'ridgecast-worker.cjessett.workers.dev' "$(dirname "$0")/../../src/client.js"; then
  echo "Cloudflare is active. Refusing to reopen anonymous Google access."
  exit 1
fi
cd "$(dirname "$0")"
project=wn3-forecast-518402
region=us-east1
name=ridgecast-soaring
bucket="$project-ridgecast-wn3"
reader="$name@$project.iam.gserviceaccount.com"
[[ "$(gcloud config get-value project)" == "$project" ]] || { echo "Select project $project first."; exit 1; }
# Inspect the saved export directly. CLI metadata names depend on the output format.
# Do not write the private snapshot into the Docker context or print it.
gcloud storage cat "gs://$bucket/ridgecast-wn3.json" --project="$project" | python3 check_snapshot.py
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
cp Dockerfile package.json package-lock.json derived.js server.js ../../src/weather.js ../../src/parcel.js "$dir/"
tag=$(cat "$dir"/* | python3 -c 'import hashlib,sys; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest()[:16])')
image="$region-docker.pkg.dev/$project/ridgecast-wn3/soaring:$tag"
if ! gcloud artifacts docker images describe "$image" --project="$project" >/dev/null 2>&1; then
  ( source ../local-build.sh )
fi
gcloud iam service-accounts describe "$reader" --project="$project" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "$name" --project="$project"
gcloud storage buckets add-iam-policy-binding "gs://$bucket" --member="serviceAccount:$reader" \
  --role=roles/storage.objectViewer \
  --condition="expression=resource.name == 'projects/_/buckets/$bucket/objects/ridgecast-wn3.json',title=forecast-only" >/dev/null
gcloud run deploy "$name" --region="$region" --project="$project" --image="$image" \
  --service-account="$reader" --no-invoker-iam-check --min=0 --max=1 --cpu=1 --memory=512Mi \
  --timeout=20s --concurrency=40 --quiet
url="https://$name-674737654808.$region.run.app/forecast.json"
curl --fail --silent --show-error --retry 4 --max-time 25 "$url" | python3 -c '
import sys,json
data=json.load(sys.stdin)
assert set(data)=={"init","sites"} and set(data["sites"])=={"sb","ojai","pine"}
for key,rows in data["sites"].items():
    assert rows and all(set(row)=={"time","tol","strength"} for row in rows)
    assert any(row["strength"] is not None for row in rows)
    print(key, len(rows), "forecast periods")
'
echo 'Verified. Visit https://cjessett.github.io/ridgecast/#forecast to see both WeatherNext 3 lift rows.'
