set -euo pipefail
mkdir -p public
if git ls-remote --exit-code origin refs/heads/data; then
  git fetch --depth=1 origin refs/heads/data
  git worktree add --detach public/data FETCH_HEAD
  test -s public/data/flights.json
  echo 'seed=false' >> "$GITHUB_OUTPUT"
else
  test "$?" = 2
  git worktree add --detach public/data HEAD
  git -C public/data switch --orphan data
  echo 'seed=true' >> "$GITHUB_OUTPUT"
fi