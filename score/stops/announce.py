"""Generate one announcement per exact packed name pair, offline."""
import argparse
import csv
import gzip
import io
import json
from pathlib import Path
import subprocess
import sys
import zipfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "voices"))
from render import ROOT, S3, digest

OUT = ROOT.parent / "stops"
NOTICE = "Announcements are AI-generated. Kuulutukset on tuotettu tekoälyllä. Utropen är AI-genererade."
READINGS = HERE / "readings.json"
SOURCES = HERE.parent / "voices/sources.sha256"
RATE = 44100
VOICE = "F2"


def coverage(paths, feed, metro=None):
    with zipfile.ZipFile(feed) as archive:
        def rows(name):
            return csv.DictReader(io.TextIOWrapper(archive.open(name + ".txt"), encoding="utf-8-sig"))
        stops = {r["stop_id"]: (r["stop_code"], r["stop_name"]) for r in rows("stops")}
        sv = {}
        for r in rows("translations"):
            if r["table_name"] == "stops" and r["language"] == "sv":
                if r["field_name"] == "stop_name":
                    sv[r["field_value"]] = r["translation"]
                elif r["field_name"] == "stop_desc":
                    sv.setdefault(r["field_value"], r["translation"])
    pairs = {}
    def add(ident, code, fi, name_sv):
        if stops[ident] != (code, fi) or not name_sv or sv.get(fi) != name_sv:
            raise ValueError((ident, code, fi, name_sv))
        pairs.setdefault((fi, name_sv), set()).add(code)

    for path in paths:
        with gzip.open(path) as f:
            routes = json.load(f)["routes"]
        for route in routes.values():
            for stop in route["stops"]:
                add(stop["id"], stop["code"], stop["name"], stop["name_sv"])
    tram_ids = {pair: min(codes) for pair, codes in pairs.items()}
    if metro:
        with gzip.open(metro) as f:
            network = json.load(f)
        stations = {s["id"]: s for s in network["stations"]}
        for direction in network["directions"]:
            for stop in direction["stops"]:
                station = stations[stop["station"]]
                add(stop["stopId"], stop["code"], station["fi"], station["sv"])
    return pairs, tram_ids


def prompts(pairs, tram_ids):
    overrides = json.loads(READINGS.read_text())
    def spoken(name):
        text = overrides.get(name, name.removesuffix(" (M)").replace("/", ", ").replace(" (", ", ").replace(")", ""))
        if any(c in text for c in ".()/0123456789"):
            raise ValueError(name)
        return text + "."
    for (fi, sv), codes in sorted(pairs.items()):
        key = tram_ids.get((fi, sv), min(codes))
        yield dict(id=key, codes=sorted(codes), fi=fi, sv=sv, prompts=[spoken(fi), spoken(sv)])


def take(tts, style, text, lang, seed):
    import numpy as np
    np.random.seed(seed)
    audio, _ = tts.synthesize(text, style, total_steps=10, speed=1.0, lang=lang)
    x = audio.flatten()
    active = np.flatnonzero(abs(x) > abs(x).max() * .004)
    x = x[max(0, active[0] - 2646):active[-1] + 4410]
    return x * min(.76 / abs(x).max(), .085 / np.sqrt(np.mean(x ** 2)))


def build(items):
    import numpy as np
    from supertonic import TTS
    for line in SOURCES.read_text().splitlines():
        sha, name = line.split()
        if name.startswith("s3/") and digest(ROOT / name) != sha:
            raise ValueError(name)
    (OUT / "clips").mkdir(parents=True, exist_ok=True)
    tts = TTS(model_dir=ROOT / "s3", auto_download=False, intra_op_num_threads=2, inter_op_num_threads=1)
    style = tts.get_voice_style(VOICE)
    for row in items:
        key = row["id"]
        row.update(seed=int(key[1:]), path=f"clips/{key}.mp3")
        path = OUT / row["path"]
        fi, sv = [take(tts, style, prompt, lang, row["seed"])
                  for prompt, lang in zip(row["prompts"], ("fi", "sv"))]
        audio = np.concatenate([fi, np.zeros(8820), sv])
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE),
                        "-ac", "1", "-i", "-", "-threads", "1", "-ar", "24000", "-c:a", "libmp3lame",
                        "-b:a", "56k", "-metadata", f"comment={NOTICE}", path],
                       input=audio.astype("<f4").tobytes(), check=True)
        row.update(duration=round(len(audio)/RATE, 4), fiEnd=round(len(fi)/RATE, 4), sha256=digest(path))
        print(key, row["prompts"], row["duration"], flush=True)


def missing(clips):
    previous = json.loads((OUT / "manifest.json").read_text())
    locked = json.loads((HERE.parent / "speech.json").read_text())["output"]
    takes = {r["id"]: r for r in previous["clips"]}
    for row in clips:
        key = row["id"]
        old = takes.get(key)
        if old is None:
            yield row
            continue
        path = f"clips/{key}.mp3"
        if (any(old[k] != row[k] for k in ("fi", "sv", "prompts"))
                or old["path"] != path or old["sha256"] != locked[f"stops/{key}.mp3"]
                or digest(OUT / path) != old["sha256"]):
            raise ValueError(f"Cannot reuse {key}")
        row.update(old, codes=row["codes"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("feed", type=Path)
    parser.add_argument("paths", type=Path, nargs="+")
    parser.add_argument("--metro", type=Path)
    parser.add_argument("--reuse", action="store_true")
    args = parser.parse_args()
    clips = list(prompts(*coverage(args.paths, args.feed, args.metro)))
    if len({r["id"] for r in clips}) != len(clips):
        raise ValueError("ambiguous platform code")
    build(list(missing(clips)) if args.reuse else clips)
    manifest = dict(version=1, notice=NOTICE, clips=clips, model=S3, voice=VOICE,
                    credit="© HSL 2026-12-12 GTFS CC BY 4.0, adapted for speech. Supertone Supertonic 3 OpenRAIL-M.",
                    gtfs=digest(args.feed), paths=[digest(p) for p in args.paths],
                    sources=digest(SOURCES), readings=digest(READINGS), script=digest(Path(__file__)))
    if args.metro:
        manifest["metro"] = digest(args.metro)
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
