"""Extract HSL tram geometry and a local service week from the public GTFS."""
import argparse
import csv
import hashlib
import io
import json
import shutil
import zipfile
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import requests
from pyproj import Transformer

URL = "https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip"
CACHE = Path(__file__).resolve().parents[3] / ".local/sources/hsl"
PROJECT = Transformer.from_crs(4326, 3879, always_xy=True)
WEEKDAYS = "monday tuesday wednesday thursday friday saturday sunday".split()


def rows(feed, table):
    with io.TextIOWrapper(feed.open(table + ".txt"), encoding="utf-8-sig", newline="") as stream:
        # The feed writes the apostrophe of Tarkk'ampujankatu as an acute accent.
        yield from csv.DictReader(line.replace("\u00b4", "'") for line in stream)


def service_days(calendar, exceptions, week):
    active = defaultdict(set)
    dates = {d.strftime("%Y%m%d"): d for d in week}
    for r in calendar:
        for key, d in dates.items():
            if r["start_date"] <= key <= r["end_date"] and r[WEEKDAYS[d.weekday()]] == "1":
                active[r["service_id"]].add(d.isoformat())
    for r in exceptions:
        if r["date"] in dates:
            days = active[r["service_id"]]
            change = days.add if r["exception_type"] == "1" else days.discard
            change(dates[r["date"]].isoformat())
    return active


def seconds(t):
    h, m, s = map(int, t.split(":"))
    return h * 3600 + m * 60 + s


def stop_times(feed, trips):
    times = defaultdict(list)
    # Stream the >1 GB table. HSL places its unquoted trip_id first.
    with feed.open("stop_times.txt") as stream:
        header = next(csv.reader([next(stream).decode("utf-8-sig")]))
        if header[0] != "trip_id":
            raise ValueError("Unexpected HSL stop_times layout")
        wanted = {k.encode() for k in trips}
        selected = (line.decode() for line in stream if line.partition(b",")[0].strip(b'"') in wanted)
        for r in csv.DictReader(selected, fieldnames=header):
            times[r["trip_id"]].append((int(r["stop_sequence"]), r["stop_id"],
                                        seconds(r["arrival_time"]), seconds(r["departure_time"])))
    if times.keys() != trips.keys():
        raise ValueError("Missing tram stop_times")
    return times


def remove_spikes(points):
    """Drop a spurious apex where a short backwards segment immediately doubles back."""
    clean = []
    for point in points:
        clean.append(point)
        if len(clean) < 4:
            continue
        a, b, c = np.diff(clean[-4:], axis=0)
        if b @ b < 30**2 and a @ b < 0 and b @ c < 0 and a @ c > 0 and a @ (a + b) > 0:
            del clean[-3]
    return clean


def locate(points, platforms):
    """Match platforms to ordered segments, accounting for loops and shared track."""
    a = np.asarray(points)
    delta = np.diff(a, axis=0)
    lengths = np.linalg.norm(delta, axis=1)
    chain = np.r_[0, lengths.cumsum()]
    unit = delta / lengths[:, None]
    matches = []
    for x, y in platforms:
        t = np.clip(((np.array([x, y]) - a[:-1]) * unit).sum(axis=1), 0, lengths)
        error = np.linalg.norm(a[:-1] + t[:, None] * unit - (x, y), axis=1)
        candidates = np.flatnonzero(error <= error.min() + 30)
        layer = []
        for i in candidates:
            s = chain[i] + t[i]
            cost, prev = 0, None
            if matches:
                best = min((m for m in matches if m[1] < s), default=None, key=lambda m: m[0])
                if best is None:
                    continue
                cost, prev = best[0], best
            layer.append((cost + error[i] ** 2, s, error[i], prev))
        if not layer:
            raise ValueError(f"No forward match at {(x, y)}")
        matches = layer
    result = []
    match = min(matches, key=lambda m: m[0])
    while match:
        _, s, error, match = match
        result.append((round(float(s), 3), round(float(error), 3)))
    return result[::-1], round(float(chain[-1]), 3)


def convert(feed, monday):
    info = next(rows(feed, "feed_info"))
    week = [monday + timedelta(days=i) for i in range(7)]
    if monday.weekday() or not all(info["feed_start_date"] <= d.strftime("%Y%m%d") <=
                                  info["feed_end_date"] for d in week):
        raise ValueError("Choose a Monday with seven days inside feed coverage")
    active = service_days(rows(feed, "calendar"), rows(feed, "calendar_dates"), week)
    routes = {r["route_id"]: r for r in rows(feed, "routes") if r["route_type"] in ("0", "900")}
    trips = {t["trip_id"]: t for t in rows(feed, "trips")
             if t["route_id"] in routes and active.get(t["service_id"])}
    times = stop_times(feed, trips)
    stops = {s["stop_id"]: s for s in rows(feed, "stops")}
    sv = {(r["field_name"], r["field_value"]): r["translation"]
          for r in rows(feed, "translations") if r["language"] == "sv"
          and r["field_name"] in ("stop_name", "stop_desc", "trip_headsign")}
    wanted = {t["shape_id"] for t in trips.values()}
    shapes = defaultdict(list)
    for r in rows(feed, "shapes"):
        if r["shape_id"] in wanted:
            shapes[r["shape_id"]].append((int(r["shape_pt_sequence"]), float(r["shape_pt_lon"]),
                                          float(r["shape_pt_lat"])))
    patterns = defaultdict(lambda: defaultdict(list))
    for tid, t in trips.items():
        line = routes[t["route_id"]]["route_short_name"]
        calls = sorted(times[tid])
        pattern = (t["shape_id"], tuple(c[1] for c in calls))
        for day in sorted(active[t["service_id"]]):
            patterns[line + "-" + t["direction_id"]][pattern].append(
                dict(date=day, trip_id=tid, arrivals=[c[2] for c in calls], departures=[c[3] for c in calls]))
    meta = dict(feed=info, week=monday.isoformat(), timezone="Europe/Helsinki")
    lines = dict(**meta, crs="EPSG:3879", routes={})
    schedule = dict(**meta, routes={}, variants={})
    for key, group in sorted(patterns.items()):
        ranked = sorted(group, key=lambda p: (-len(group[p]), -len(p[1]), p))
        for rank, (shape, ids) in enumerate(ranked):
            name = key if not rank else f"{key}~{rank}"
            runs = sorted(group[shape, ids], key=lambda r: (r["date"], r["departures"][0], r["trip_id"]))
            trip = trips[runs[0]["trip_id"]]
            route = routes[trip["route_id"]]
            points = []
            for _, lon, lat in sorted(shapes[shape]):
                pt = [round(v, 3) for v in PROJECT.transform(lon, lat)]
                if not points or pt != points[-1]:
                    points.append(pt)
            raw_count = len(points)
            points = remove_spikes(points)
            platforms = []
            for sid in ids:
                st = stops[sid]
                x, y = PROJECT.transform(float(st["stop_lon"]), float(st["stop_lat"]))
                platforms.append(dict(id=sid, code=st["stop_code"], platform=st["platform_code"].strip(),
                                      name=st["stop_name"], name_sv=sv.get(("stop_name", st["stop_name"]))
                                      or sv.get(("stop_desc", st["stop_name"])),
                                      x=round(x, 3), y=round(y, 3)))
            try:
                positions, length = locate(points, [(p["x"], p["y"]) for p in platforms])
            except ValueError as exc:
                raise ValueError(f"{name} {shape}: {exc}") from exc
            for p, (s, offset) in zip(platforms, positions):
                p.update(s=s, offset=offset)
            geometry = dict(line=route["route_short_name"], route_id=route["route_id"],
                            direction=int(trip["direction_id"]), shape_id=shape, points=points,
                            stops=platforms, length=length, headsign=trip["trip_headsign"],
                            spikes_removed=raw_count - len(points),
                            headsign_sv=sv.get(("trip_headsign", trip["trip_headsign"])), color=route.get("route_color"))
            target = schedule["variants"] if rank else lines["routes"]
            target[name] = geometry
            schedule["routes"][name] = runs
    return lines, schedule


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--week", type=date.fromisoformat, help="Monday (default first full week)")
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / "hsl.zip"
    if args.refresh or not path.exists():
        temp = path.with_suffix(".part")
        with requests.get(URL, stream=True, timeout=120) as response:
            response.raise_for_status()
            with temp.open("wb") as out:
                shutil.copyfileobj(response.raw, out)
        with zipfile.ZipFile(temp) as feed:
            next(rows(feed, "feed_info"))
        temp.replace(path)
    with zipfile.ZipFile(path) as feed:
        start = date.fromisoformat(next(rows(feed, "feed_info"))["feed_start_date"])
        lines, schedule = convert(feed, args.week or start + timedelta(days=-start.weekday() % 7))
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    for name, data in [("lines", lines), ("schedule", schedule)]:
        data.update(sha256=digest, source=URL)
        dest = CACHE / (name + ".json")
        dest.with_suffix(".tmp").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")),
                                            encoding="utf-8")
        dest.with_suffix(".tmp").replace(dest)
        print(dest, len(data["routes"]), "patterns")


if __name__ == "__main__":
    main()
