#!/usr/bin/env bash
set -euo pipefail
umask 022
cd "$(dirname "$0")/../.."
project=wn3-forecast-518402
region=us-east1
service=ridgecast-soaring
secret=ridgecast-cloudflare
worker=ridgecast-wn3@$project.iam.gserviceaccount.com
cf=automation/cloudflare
verify(){ node "$cf/verify.mjs" "$1"; }
[[ "$(gcloud config get-value project)" == "$project" ]] || { echo "Select $project first.";exit 1; }
node -e 'if(+process.versions.node.split(".")[0]<22)throw Error("Use Node 22 or newer")'
git fetch origin main
[[ "$(git branch --show-current)" == main && "$(git rev-parse HEAD)" == "$(git rev-parse FETCH_HEAD)" && -z "$(git status --porcelain --untracked-files=no)" ]] || {
  echo 'Start from a clean tracked checkout of origin/main.'; exit 1;
}
if [[ "${1:-}" != --finish ]]; then
  docker info >/dev/null
  gcloud run jobs describe ridgecast-wn3 --project="$project" --region="$region" >/dev/null
  export CLOUDFLARE_ACCOUNT_ID=e5dae00d807468b9ce96b5e74cca0b74
  wrangler=(npx --yes wrangler@4.176.2)
  "${wrangler[@]}" whoami --config "$cf/wrangler.jsonc"
  umask 077
  temp=$(mktemp -d)
  trap 'rm -rf "$temp"' EXIT
  if ! gcloud secrets describe "$secret" --project="$project" >/dev/null 2>&1; then
    python3 -c 'import secrets,sys;sys.stdout.write(secrets.token_hex(32))' |
     gcloud secrets create "$secret" --project="$project" --replication-policy=automatic --data-file=-
  fi
  version=$(gcloud secrets versions describe latest --secret="$secret" --project="$project" --format='value(name)')
  version=${version##*/}
  [[ "$version" =~ ^[0-9]+$ ]] || { echo 'Invalid signing secret version';exit 1; }
  gcloud secrets versions access "$version" --secret="$secret" --project="$project" |
    python3 -c 'import json,re,sys
k=sys.stdin.read().strip()
if not re.fullmatch("[0-9a-f]{64}",k):sys.exit("Invalid signing key")
json.dump(dict(PUBLISH_KEY=k),sys.stdout)' > "$temp/upload.json"
  gcloud secrets add-iam-policy-binding "$secret" --project="$project" --role=roles/secretmanager.secretAccessor --member="serviceAccount:$worker" --condition=None >/dev/null
  unset PUBLISH_KEY
  "${wrangler[@]}" deploy --config "$cf/wrangler.jsonc" --secrets-file "$temp/upload.json"
  rm -f "$temp/upload.json"
  umask 022
  RIDGECAST_CF_VERSION="$version" bash automation/setup.sh personal-profiles
fi
verify feeds
if grep -q 'ridgecast-soaring-674737654808.us-east1.run.app' src/client.js; then
  python3 - <<'PY'
from pathlib import Path
p=Path("src/client.js")
s=p.read_text()
old="https://ridgecast-soaring-674737654808.us-east1.run.app"
if s.count(old)!=1:raise SystemExit("Unexpected Ridgecast client version")
p.write_text(s.replace(old,"https://ridgecast-worker.cjessett.workers.dev").replace("Approximate IP location uses ${external('https://www.nro.net/','NRO')} statistics under CC BY 4.0.","Cloudflare checks country availability before serving cached estimates."))
PY
  git commit --only -m 'Serve verified WeatherNext feeds from Cloudflare KV' -- src/client.js
  git push origin HEAD:main
fi
verify pages
verify feeds
gcloud run services update "$service" --project="$project" --region="$region" --invoker-iam-check --quiet
for member in allUsers allAuthenticatedUsers; do
  policy=$(gcloud run services get-iam-policy "$service" --project="$project" --region="$region" --format=json)
  if printf '%s' "$policy" | python3 -c 'import json,sys;sys.exit(not any(b["role"]=="roles/run.invoker" and sys.argv[1] in b["members"] for b in json.load(sys.stdin).get("bindings",[])))' "$member"; then
    gcloud run services remove-iam-policy-binding "$service" --project="$project" --region="$region" --member="$member" --role=roles/run.invoker --all --quiet
  fi
done
verify private
verify feeds
echo 'Verified Pages on Cloudflare and anonymous Cloud Run requests denied.'
