"""Run python3 scripts/paraglide.py [output-directory] [request-limit].
Resume with the same directory. Use a directory outside the checkout.
Review candidates for aircraft type, actual takeoff and overlap with existing
tracks before passing them to WN3-PG. Missing dates are never negative examples.
"""
import hashlib
import json
import math
import re
import sys
import time
from collections import Counter, deque
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urldefrag, urlsplit, quote
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.robotparser import RobotFileParser
from urllib.error import HTTPError
from zoneinfo import ZoneInfo

ROOT = "http://www.paraglide.net/index.htm"
BOT = "RidgecastArchive"
SITES = {"Santa Barbara": (34.494033, -119.70265),
         "Ojai": (34.47, -119.29), "Pine Mountain": (34.64, -119.32)}


def allowed(url):
    p = urlsplit(url)
    return p.scheme in ("http", "https") and p.netloc.lower() in (
        "www.paraglide.net", "paraglide.net")


class LocalRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed(newurl):
            raise ValueError("external redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Links(HTMLParser):
    def __init__(self, base):
        super().__init__()
        self.base = base
        self.urls = []

    def handle_starttag(self, tag, attrs):
        if tag not in ("base", "a", "area", "frame", "iframe"):
            return
        key = "src" if tag.endswith("frame") else "href"
        link = (dict(attrs).get(key) or "").strip().replace("\\", "/")
        url = urldefrag(urljoin(self.base, quote(link, safe="/:%?&=#+"))).url
        if tag == "base":
            self.base = url
        elif allowed(url) and Path(urlsplit(url).path).suffix.lower() in (
                "", ".htm", ".html", ".shtml", ".php", ".igc"):
            self.urls.append(url)


def inspect_track(data):
    lines = data.decode("latin1").splitlines()
    date = next((m[1] for line in lines if
                 (m := re.match(r"H[FO]DTE(?:DATE:)?(\d{6})", line))), None)
    fixes = [line[:35] for line in lines if re.match(
        r"B\d{6}\d{7}[NS]\d{8}[EW]A(?:\d{5}|-\d{4}){2}", line)]
    if not date or len(set(fixes)) < 30:
        raise ValueError("missing date or insufficient valid fixes")
    b = fixes[0]
    start = datetime.strptime(date + b[1:7], "%d%m%y%H%M%S").replace(tzinfo=timezone.utc)
    lat = (int(b[7:9]) + int(b[9:14])/60000) * (1 if b[14] == "N" else -1)
    lon = (int(b[15:18]) + int(b[18:23])/60000) * (1 if b[23] == "E" else -1)
    distances = {site: 6371 * 2 * math.asin(math.sqrt(
        math.sin(math.radians(lat-y)/2)**2 +
        math.cos(math.radians(y))*math.cos(math.radians(lat)) *
        math.sin(math.radians(lon-x)/2)**2)) for site, (y, x) in SITES.items()}
    site = min(distances, key=distances.get)
    key = hashlib.sha256((date + "\n".join(fixes)).encode()).hexdigest()
    return dict(first_utc=start.isoformat(), day=str(start.astimezone(
        ZoneInfo("America/Los_Angeles")).date()), nearest=site,
        km=round(distances[site], 2), fixes=len(fixes), key=key,
        status="candidate" if distances[site] <= 40 else "outside")


def crawl(folder, limit, fetch, delay=1):
    folder.mkdir(parents=True, exist_ok=True)
    manifest = folder / "manifest.jsonl"
    done, keys, failed = {}, set(), {}
    print(f"Loading {manifest.resolve()} | limit {limit}", flush=True)
    total = limit
    if manifest.exists():
        for line in manifest.read_text().splitlines():
            row = json.loads(line)
            if row["status"] == "error":
                failed[row["url"]] = row["parent"]
            else:
                failed.pop(row["url"], None)
                done[row["url"]] = row
                if row["status"] == "candidate":
                    keys.add(row["key"])
    print(f"Resuming with {len(done)} completed URLs, {len(keys)} candidates", flush=True)
    queue = deque([(ROOT, None)])
    seen = set()
    counts = Counter()
    with manifest.open("a") as out:
        retrying = False
        while (queue or failed) and limit > 0:
            if not queue:
                retrying = True
                queue.extend(failed.items())
                failed.clear()
            url, parent = queue.popleft()
            if url in seen or (url in failed and not retrying):
                continue
            seen.add(url)
            if url in done:
                queue.extend((u, url) for u in done[url].get("links", []) if allowed(u))
                continue
            limit -= 1
            print(f"[{total-limit}/{total}] {url}", flush=True)
            row = dict(url=url, parent=parent)
            try:
                time.sleep(delay)
                final, data = fetch(url)
                if urlsplit(final).path.lower().endswith(".igc") or re.search(
                        rb"(?m)^H[FO]DTE", data):
                    row.update(inspect_track(data))
                    if row["status"] == "candidate":
                        key = row["key"]
                        if key in keys:
                            row["status"] = "duplicate"
                        else:
                            (folder / (key + ".igc")).write_bytes(data)
                            keys.add(key)
                else:
                    parser = Links(final)
                    parser.feed(data.decode("latin1"))
                    row.update(status="page", links=parser.urls)
                    for link in parser.urls:
                        push = queue.appendleft if urlsplit(link).path.lower().endswith(".igc") else queue.append
                        push((link, url))
            except (OSError, ValueError, AssertionError) as exc:
                row.update(status="error", reason=str(exc))
            print(json.dumps(row), file=out, flush=True)
            counts[row["status"]] += 1
            detail = row.get("reason", row.get("day", ""))
            if "links" in row:
                detail = f"{len(row['links'])} links"
            print(f"  {row['status']} {detail} | {len(keys)} unique candidates", flush=True)
    print(dict(counts), "unique candidates", len(keys))
    if not keys:
        raise SystemExit("No candidates yet. Check manifest.jsonl for errors or remaining links.")


if __name__ == "__main__":
    opener = build_opener(LocalRedirect)
    rules = {}

    def read(url):
        print(f"  GET {url} (20s socket timeout)", flush=True)
        with opener.open(Request(url, headers={"User-Agent": BOT}), timeout=20) as response:
            data = response.read(10000001)
            if len(data) > 10000000:
                raise ValueError("size limit")
            return response.url, data

    def fetch(url):
        robot_url = urljoin(url, "/robots.txt")
        if robot_url not in rules:
            policy = RobotFileParser(robot_url)
            try:
                policy.parse(read(robot_url)[1].decode(errors="replace").splitlines())
            except HTTPError as exc:
                if exc.code != 404:
                    raise
                policy.parse([])
            rules[robot_url] = policy
        policy = rules[robot_url]
        if not policy.can_fetch(BOT, url):
            raise ValueError("robots exclusion")
        pause = policy.crawl_delay(BOT) or 0
        if pause:
            print(f"  Waiting {pause}s per robots.txt", flush=True)
            time.sleep(pause)
        return read(url)

    crawl(Path(sys.argv[1] if len(sys.argv) > 1 else "../paraglide-review"),
          int(sys.argv[2]) if len(sys.argv) > 2 else 500, fetch)
