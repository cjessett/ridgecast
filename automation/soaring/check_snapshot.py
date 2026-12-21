"""Validate the existing private forecast without logging measurements."""
import json
import sys
from datetime import datetime, timezone, timedelta


def check(data, now):
    if not isinstance(data, dict) or data.get("format") != "ridgecast-wn3-v1":
        raise ValueError("Unexpected snapshot format. Check the deployed forecast job.")
    if data.get("mode") == "surface":
        raise ValueError("The saved forecast is surface-only. Run bash automation/setup.sh personal-profiles to enable billed profile reads.")
    if data.get("mode") != "profiles" or not isinstance(data.get("sites"), dict):
        raise ValueError("Snapshot is missing profile data or launch sites.")
    try:
        init = datetime.strptime(data["init"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except (KeyError, TypeError, ValueError):
        raise ValueError("Invalid forecast initialization time.") from None
    if now - init >= timedelta(hours=24):
        raise ValueError("Saved profile run is at least 24 hours old. Check the latest ridgecast-wn3 execution and scheduler.")
    for site in ("sb", "ojai", "pine"):
        rows = data["sites"].get(site)
        if not isinstance(rows, list) or not any(
            isinstance(row, dict) and row.get("dew") is not None and row.get("profile") and row.get("solar") is not None
            for row in rows
        ):
            raise ValueError(f"Snapshot lacks a usable profile, dew point or sunlight for {site}. Run bash automation/setup.sh personal-profiles.")
    return init


if __name__ == "__main__":
    try:
        init = check(json.load(sys.stdin), datetime.now(timezone.utc))
    except json.JSONDecodeError:
        sys.exit("Could not read the private snapshot as JSON. Check the gcloud message above for a missing file or access error.")
    except ValueError as exc:
        sys.exit(str(exc))
    print(f"Verified saved profiles for all three sites. Run {init:%Y-%m-%d %H:%M UTC}.")
