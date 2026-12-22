"""Diagnose the pinned central-city source cache without fetching or writing data."""
from argparse import ArgumentParser
import ast
import hashlib
import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
# Published Kaari receipt values (docs/surveys.md). The first four stage pins
# below are read from the consumers, without importing their build scripts.
KAARI = (
    "c4a2c85d8f8f463d4489d309029fa7ae4a6d0f2e42d5f2c92077bce53d06fef0",
    "04840b1a2fcb5fb51fc8e0ac83cf72695e5f8d46d0766dce0bf611d97d9e57b4",
)
HEX = re.compile(r"[0-9a-f]{64}")


def digest(value):
    if not isinstance(value, str) or not HEX.fullmatch(value):
        raise ValueError(f"invalid SHA-256: {value!r}")
    return value


def pins():
    def read(stage, fields):
        tree = ast.parse((ROOT / "compiler/sources" / stage / "build.py").read_text())
        constants = {
            node.targets[0].id: node.value.value
            for node in tree.body
            if isinstance(node, ast.Assign) and len(node.targets) == 1
            and isinstance(node.targets[0], ast.Name) and isinstance(node.value, ast.Constant)
        }
        return tuple(digest(constants[name]) for name in fields)

    return dict(north=read("etela", ("NORTH_SHA", "OSM_SHA")),
                etela=read("kaari", ("ETELA_SHA", "OSM_SHA")), kaari=KAARI)


def diagnose(cache, expected):
    root = cache.resolve()
    reports = {}

    def path(relative):
        p = Path(relative)
        if p.is_absolute() or ".." in p.parts:
            raise ValueError(f"not a cache-relative path: {relative}")
        p = (root / p).resolve()
        if not p.is_relative_to(root):
            raise ValueError(f"path escapes source cache: {relative}")
        return p

    def sha(relative):
        with path(relative).open("rb") as f:
            return hashlib.file_digest(f, "sha256").hexdigest()

    def inspect(relative, pin=None):
        if relative in reports:
            return reports[relative]
        errors = []
        report = reports[relative] = dict(expected=pin, sha256=None, matches_pin=None,
                                           files_checked=0, errors=errors)

        def artifact(name, want):
            try:
                wanted = digest(want)
                actual = sha(name)
                report["files_checked"] += 1
                if actual != wanted:
                    errors.append(dict(path=name, reason="hash_mismatch", expected=wanted, actual=actual))
            except (OSError, ValueError) as err:
                errors.append(dict(path=name, reason=str(err)))

        try:
            actual = report["sha256"] = sha(relative)
            if pin is not None:
                report["matches_pin"] = actual == pin
            doc = json.loads(path(relative).read_bytes())
            folder = str(Path(relative).parent)
            if folder.endswith("helsinki"):
                for name, row in doc["inputs"].items():
                    artifact(f"{folder}/raw/{name}", row["sha256"])
                output_folder = "helsinki/normalized" if folder == "helsinki" else folder
                for name, want in doc["outputs"].items():
                    artifact(f"{output_folder}/{name}", want)
                parent = {"north/helsinki": "helsinki", "etela/helsinki": "north/helsinki",
                          "kaari/helsinki": "etela/helsinki"}.get(folder)
                if parent:
                    receipt = f"{parent}/manifest.json"
                    artifact(receipt, doc["baseline"])
                    if parent == "helsinki":
                        inspect(receipt)
            else:
                artifact(f"{folder}/features.jsonl", doc["sha256"])
                artifact("osm/Helsinki.osm.pbf", doc["source"]["sha256"])
                artifact(f"{folder}/Helsinki.osm.pbf", doc["source"]["sha256"])
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as err:
            errors.append(dict(path=relative, reason=str(err)))
        return report

    for area, (municipal, osm) in expected.items():
        inspect(f"{area}/helsinki/manifest.json", municipal)
        inspect(f"{area}/osm/manifest.json", osm)
    return dict(ok=all(not r["errors"] and r["matches_pin"] is not False for r in reports.values()),
                receipts=reports)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, nargs="?", default=ROOT / ".local/sources")
    args = parser.parse_args()
    result = diagnose(args.cache, pins())
    print(json.dumps(result, indent=2))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
