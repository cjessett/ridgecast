set -euo pipefail
cd public/data
test -s flights.json
mode=${1:?expected live or archive}
for attempt in 1 2 3 4; do
  git add -f -- '*.json'
  if git diff --cached --quiet; then exit 0; fi
  git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -qm "Update $mode snapshots"
  sha=$(git rev-parse HEAD)
  if git push origin "$sha:refs/heads/data"; then exit 0; fi
  if [[ $attempt == 4 ]]; then exit 1; fi
  git fetch --depth=1 origin refs/heads/data
  if [[ $(git rev-parse FETCH_HEAD) == "$sha" ]]; then exit 0; fi
  git switch --detach FETCH_HEAD
  if [[ $mode == live ]]; then
    git restore --source="$sha" -- 'wind-*.json' cams.json report.json video.json
  fi
  node ../../scripts/reconcile.mjs "$mode" "$sha"
done