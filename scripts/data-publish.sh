set -euo pipefail
cd public/data
test -s flights.json
git add -f -- '*.json'
if ! git diff --cached --quiet; then
  git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -qm "Update $1 snapshots"
  sha=$(git rev-parse HEAD)
  cd ../..
  git push origin "$sha:refs/heads/data"
fi