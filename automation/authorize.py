"""One-time desktop consent for the read-only WeatherNext source."""
import json
import subprocess
import sys
from pathlib import Path

from google_auth_oauthlib.flow import InstalledAppFlow

SCOPE = "https://www.googleapis.com/auth/devstorage.read_only"


def authorize(client, project):
    config = json.loads(Path(client).read_text()).get("installed", {})
    if (not config.get("client_id", "").endswith(".apps.googleusercontent.com")
            or not config.get("client_secret")):
        raise SystemExit("Use the downloaded Desktop app OAuth client JSON.")
    # Never follow authorization or token endpoints supplied by a file.
    config["auth_uri"] = "https://accounts.google.com/o/oauth2/v2/auth"
    config["token_uri"] = "https://oauth2.googleapis.com/token"
    flow = InstalledAppFlow.from_client_config(
        {"installed": config}, scopes=[SCOPE], autogenerate_code_verifier=True)
    try:
        flow.run_local_server(host="127.0.0.1", port=0, timeout_seconds=300,
                              authorization_prompt_message="Sign in with your approved account in the browser.",
                              prompt="consent", access_type="offline", include_granted_scopes="false")
    except Exception as exc:
        raise SystemExit(f"Sign-in failed ({type(exc).__name__}). No secret uploaded.") from None
    token = flow.oauth2session.token
    scopes = token.get("scope", [])
    if isinstance(scopes, str):
        scopes = scopes.split()
    if set(scopes) != {SCOPE} or not token.get("refresh_token"):
        raise SystemExit("Expected a read-only offline grant. No secret uploaded.")
    grant = dict(type="authorized_user", client_id=config["client_id"],
                 client_secret=config["client_secret"], refresh_token=token["refresh_token"])
    subprocess.run(["gcloud", "secrets", "versions", "add", "ridgecast-weather-reader",
                    "--project=" + project, "--data-file=-"], input=json.dumps(grant).encode(), check=True)


if __name__ == "__main__":
    authorize(*sys.argv[1:])
