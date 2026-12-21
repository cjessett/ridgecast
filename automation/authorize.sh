#!/usr/bin/env bash
# Run interactively in Cloud Shell or locally with an authenticated gcloud CLI.
set -euo pipefail
umask 077
project=$(gcloud config get-value project 2>/dev/null)
client=${1:?Provide the path to a dedicated Desktop OAuth client JSON}
secret=ridgecast-weather-reader
gcloud secrets describe "$secret" --project="$project" >/dev/null
python3 - "$client" <<'PY'
import json, sys
with open(sys.argv[1]) as f:
    if "installed" not in json.load(f):
        raise SystemExit("Use a Desktop app OAuth client, not a web client or service key.")
PY
echo "Only proceed if you trust the administrators and worker code in $project."
read -r -p 'Confirm the destination by typing the project ID: ' confirm
[[ "$project" == "$confirm" ]] || exit 1
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
mode=${2:-}
set --
case "$mode" in
  --no-browser|--no-launch-browser) set -- --no-browser ;;
  '') if [[ "${CLOUD_SHELL:-}" == true ]]; then set -- --no-browser; fi ;;
  *) echo 'Expected --no-browser or no flag.' >&2; exit 2 ;;
esac
if (( $# )); then
  echo 'Run the generated remote-bootstrap command on a trusted computer with gcloud 372+ and a browser. Paste its result only here.'
fi
# Separate configuration avoids overwriting personal ADC or uploading an existing file.
CLOUDSDK_CONFIG="$dir" gcloud auth application-default login --client-id-file="$client" \
  --scopes=https://www.googleapis.com/auth/devstorage.read_only "$@"
python3 - "$dir/application_default_credentials.json" "$client" <<'PY'
import json, sys
with open(sys.argv[1]) as f, open(sys.argv[2]) as client:
    info = json.load(f)
    if (info.get("type") != "authorized_user" or
        info.get("client_id") != json.load(client)["installed"]["client_id"] or
        not info.get("refresh_token") or not info.get("client_secret")):
        raise SystemExit("No matching offline grant. No secret uploaded.")
PY
gcloud secrets versions add "$secret" --project="$project" --data-file="$dir/application_default_credentials.json"
echo "Personal reader connected. Use setup.sh personal-surface or personal-profiles."
