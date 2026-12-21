#!/usr/bin/env bash
# Desktop-only consent. The admin gcloud session only manages the secret.
set -euo pipefail
umask 077
if [[ "${CLOUD_SHELL:-}" == true || $# != 1 ]]; then
  echo 'Run on your computer with a local browser: bash automation/authorize.sh ~/Downloads/wn-desktop.json' >&2
  exit 2
fi
client=$1
[[ -r "$client" ]] || { echo 'Cannot read desktop client JSON.' >&2; exit 1; }
project=$(gcloud config get-value project)
secret=ridgecast-weather-reader
gcloud secrets describe "$secret" --project="$project" >/dev/null
echo "Only proceed if you trust the administrators and worker code in $project."
read -r -p 'Confirm the destination by typing the project ID: ' confirm
[[ "$project" == "$confirm" ]] || exit 1
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
python3 -m venv "$dir"
"$dir/bin/python" -m pip -q install 'google-auth-oauthlib>=1.2,<2'
"$dir/bin/python" "$(dirname "$0")/authorize.py" "$client" "$project"
echo "Personal reader connected. Use setup.sh personal-surface or personal-profiles in Cloud Shell."
