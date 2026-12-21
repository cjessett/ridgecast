#!/usr/bin/env bash
set -euo pipefail
[[ $# -gt 0 && -f "$1" ]] || { echo "Pass the path to your EJ flight CSV first."; exit 1; }
venv="${XDG_CACHE_HOME:-$HOME/.cache}/ridgecast-replay"
if [[ ! -x "$venv/bin/python" ]]; then
  python3 -m venv "$venv"
fi
"$venv/bin/python" -m pip install -q 'xarray>=2025.9' 'zarr>=3.1.3,<4' 'obstore>=0.12,<0.13' google-auth requests numcodecs
exec "$venv/bin/python" "$(dirname "$0")/lift_replay.py" "$@"
