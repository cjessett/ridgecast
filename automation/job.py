"""Publish a single private point extract. No HTTP server or credentials on disk."""
import json
import os
from datetime import datetime, timezone

import numpy as np
import weathernext as wn

OBJECT = "ridgecast-wn3.json"


def add_sunlight(session, path, generation, surface, init):
    """Migrate a matching snapshot without another paid ensemble read."""
    response = session.get(f"{path}/{OBJECT}", params={"alt":"media", "generation":generation}, timeout=20)
    response.raise_for_status()
    data = response.json()
    if data["init"] != str(init)+"Z":
        raise ValueError("Snapshot cycle mismatch")
    start = datetime.fromisoformat(data["init"])
    def lead(row):
        return int((datetime.fromisoformat(row["time"]) - start).total_seconds() // 3600)
    hours = {lead(row) for rows in data["sites"].values() for row in rows if row.get("profile")}
    solar = wn.crop(surface, init, [wn.SOLAR], hours)
    for site, rows in data["sites"].items():
        y, x = wn.grid_index(solar, wn.SITES[site][0])
        values = solar[wn.SOLAR].isel(lat=y, lon=x)
        for row in rows:
            if row.get("profile"):
                row["solar"] = wn.num(values.sel(lead_time=np.timedelta64(lead(row), "h")).item()/3600)
    return data


def refresh(session, provider, bucket, project, now):
    path = f"https://storage.googleapis.com/storage/v1/b/{bucket}/o"
    response = session.get(f"{path}/{OBJECT}", timeout=20)
    if response.status_code == 404:
        generation, previous = "0", {}
    else:
        response.raise_for_status()
        obj = response.json()
        generation, previous = obj["generation"], obj.get("metadata", {})
    mode = "profiles" if project else "surface"
    surface = wn.open_group(provider)
    ready = wn.runs(surface, now)
    if not ready:
        raise ValueError("No recent surface cycle")
    # Avoid even opening the billed store when the newest possible run is cached.
    def cached(cycles):
        stamp = str(max(cycles)) + "Z"
        return previous.get("mode") == mode and previous.get("init", "") >= stamp
    data = None
    upgrade = project and previous.get("mode") == mode and previous.get("solar") != "1"
    if upgrade and cached(ready):
        data = add_sunlight(session, path, generation, surface, max(ready))
    elif cached(ready):
        return "Already current"
    air = None
    if project and data is None:
        air = wn.open_group(provider, project)
        ready &= wn.runs(air, now)
        if not ready:
            raise ValueError("No common recent cycle")
        if upgrade and cached(ready):
            data = add_sunlight(session, path, generation, surface, max(ready))
        elif cached(ready):
            return "Waiting for a newer common cycle"
    if data is None:
        data = wn.extract(surface, air, now)
    if project and any(not any(r.get("solar") is not None for r in rows) for rows in data["sites"].values()):
        raise ValueError("Missing WeatherNext sunlight")
    if data["init"] < previous.get("init", ""):
        raise ValueError("Refusing to replace a newer cycle")
    # Single generation-conditional upload keeps the prior file on failure.
    meta = dict(name=OBJECT, contentType="application/json", cacheControl="private,no-store",
                metadata=dict(init=data["init"], mode=mode, solar="1" if project else "0"))
    boundary = "ridgecast-wn3-multipart"
    body = "".join(f"--{boundary}\r\nContent-Type: application/json\r\n\r\n"
                   + json.dumps(part, separators=(",", ":"), allow_nan=False) + "\r\n"
                   for part in (meta, data)) + f"--{boundary}--\r\n"
    url = path.replace("/storage/v1/", "/upload/storage/v1/")
    result = session.post(url, params=dict(uploadType="multipart", ifGenerationMatch=generation),
                          headers={"Content-Type": f"multipart/related; boundary={boundary}"},
                          data=body.encode(), timeout=30)
    result.raise_for_status()
    return f"Saved {mode} run {data['init']}"


def source_credentials(worker, path):
    if not path:
        return worker
    # The output session always uses the worker. Only the source sees the grant.
    from google.oauth2.credentials import Credentials
    with open(path, encoding="utf8") as stream:
        info = json.load(stream)
    if info.get("type") != "authorized_user":
        raise ValueError("Expected a personal OAuth grant")
    return Credentials.from_authorized_user_info(
        {k: info[k] for k in ("client_id", "client_secret", "refresh_token")},
        scopes=["https://www.googleapis.com/auth/devstorage.read_only"])


if __name__ == "__main__":
    import google.auth
    from google.auth.transport.requests import AuthorizedSession
    from obstore.auth.google import GoogleCredentialProvider
    creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
    source = source_credentials(creds, os.environ.get("WN_USER_GRANT"))
    session = AuthorizedSession(creds)
    print(refresh(session, GoogleCredentialProvider(credentials=source),
                  os.environ["OUTPUT_BUCKET"], os.environ.get("PROFILE_PROJECT"), datetime.now(timezone.utc)))

    if os.environ.get("CF_PUBLISH_KEY"):
        # Publish even when refresh reused a cycle. Never send the GCS file
        # outside this container, or give Google authorization to Cloudflare.
        import subprocess
        bucket = os.environ["OUTPUT_BUCKET"]
        response = session.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o/{OBJECT}",
                               params={"alt":"media"}, timeout=25)
        response.raise_for_status()
        subprocess.run(["node", "automation/cloudflare/publish.mjs"],
                       input=response.content, check=True, timeout=90)
