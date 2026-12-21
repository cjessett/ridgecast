# Sourced inside a subshell. The caller supplies region, image and dir.
docker info >/dev/null 2>&1 || { echo "Start Docker Desktop or your Docker engine and retry." >&2; exit 1; }
if [[ "$(docker context show 2>/dev/null || true)" == colima* ]] && ! command -v docker-credential-desktop >/dev/null; then
  # Preserve the active socket and plugins, without inheriting Desktop's keychain.
  original=${DOCKER_CONFIG:-"$HOME/.docker"}
  socket=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
  [[ "$socket" == unix://* ]] || { echo 'Expected a local Colima socket.' >&2; exit 1; }
  config=$(mktemp -d)
  trap 'rm -rf "$config"' EXIT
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
    echo "Registry upload failed after three attempts." >&2
    exit 1
  fi
done
