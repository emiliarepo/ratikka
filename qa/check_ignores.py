"""Check Git visibility, optionally syncing the exact JavaScript rules after npm ci."""
import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path


BEGIN = "# BEGIN generated JavaScript (npm run ignores:sync)\n"
END = "# END generated JavaScript\n"


def output_path(name):
    # Reject Git pattern syntax, path escapes and ambiguous line-based inventory.
    if not isinstance(name, str) or not re.fullmatch(r"[\w./ -]+\.[mc]?js", name):
        raise ValueError(f"Unsafe output name: {name!r}")
    path = Path(name)
    if path.is_absolute() or '..' in path.parts or path.as_posix() != name:
        raise ValueError(f"Unsafe output path: {name!r}")
    return path


def compiler_outputs(stage):
    # Use the installed compiler's real project graph, including untracked inputs.
    for config, base in (("tsconfig.json", Path("web")), ("tsconfig.tools.json", Path("."))):
        folder = stage / config
        lines = subprocess.check_output([
            "node", "node_modules/typescript/bin/tsc", "-p", config, "--noCheck",
            "--outDir", folder, "--listEmittedFiles", "--pretty", "false",
        ], text=True, stderr=subprocess.STDOUT).splitlines()
        if not lines:
            raise ValueError(f"No outputs from {config}")
        for line in lines:
            if not line.startswith("TSFILE: "):
                raise ValueError(f"Unexpected compiler output: {line}")
            file = Path(line.removeprefix("TSFILE: "))
            relative = output_path(str(file.relative_to(folder)))
            if not file.is_file():
                raise ValueError(f"Missing staged output: {file}")
            yield base / relative, file

    # Browser expressions are copied selectively and traverse changes extension.
    names = json.loads(subprocess.check_output([
        "node", stage / "tsconfig.tools.json/scripts/browser-expressions.mjs", "--list-outputs",
    ]))
    if not isinstance(names, list) or not names:
        raise ValueError("Invalid browser expression inventory")
    for name in names:
        yield output_path(name), None


def inventory(tracked, previous):
    outputs = set()
    reserved = {str(parent).casefold() for path in tracked for parent in (path, *path.parents)}
    with tempfile.TemporaryDirectory() as directory:
        for path, staged in compiler_outputs(Path(directory).resolve()):
            key = str(path).casefold()
            if key in reserved or path.is_symlink() or git_path(path) != path or path.is_dir():
                raise ValueError(f"Conflicting output: {path}")
            if path not in previous and path.exists() and (
                    not staged or not path.is_file() or path.read_bytes() != staged.read_bytes()):
                raise ValueError(f"Review existing file before ignoring: {path}")
            reserved.add(key)
            outputs.add(path)
    return outputs


def managed_rules(tracked, sync):
    rules = Path(".gitignore")
    if rules.is_symlink():
        raise ValueError("Refusing symlinked .gitignore")
    original = rules.read_bytes().decode()
    if original.count(BEGIN) != 1 or original.count(END) != 1:
        raise ValueError("Expected one generated JavaScript block")
    before, body = original.split(BEGIN)
    if not before.endswith("\n") or END not in body:
        raise ValueError("Invalid generated JavaScript markers")
    block, after = body.split(END)
    previous = [output_path(line[1:]) for line in block.splitlines() if line.startswith("/")]
    if len(set(previous)) != len(block.splitlines()):
        raise ValueError("Unexpected or duplicate rule in generated block")
    old = set(previous)
    outputs = inventory(tracked, old)
    # Retain established order so a rename only touches the affected rules.
    ordered = [path for path in previous if path in outputs] + sorted(outputs - old)
    updated = before + BEGIN + "".join(f"/{path}\n" for path in ordered) + END + after
    if sync and updated != original:
        if rules.read_bytes() != original.encode():
            raise ValueError(".gitignore changed during sync")
        rules.write_bytes(updated.encode())
    elif updated != original:
        for path in sorted(outputs ^ old):
            print("Missing" if path in outputs else "Stale", f"generated rule for {path}")
        print("Run npm run ignores:sync")
    return outputs, old - outputs, not sync and updated != original


def git_path(path):
    # Git tracks a symlink, never a path inside its target.
    for parent in reversed(path.parents):
        if parent.is_symlink():
            return parent
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sync", action="store_true", help="update only the generated block")
    args = parser.parse_args()
    tracked = {Path(p) for p in subprocess.check_output(
        ["git", "ls-files", "-z"], text=True).split("\0") if p}
    try:
        outputs, removed, drift = managed_rules(tracked, args.sync)
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        print(getattr(error, "output", None) or error)
        return 1
    protected = outputs | {Path(p) for p in (
        ".local/reference/ratikka/index.html", ".local/private.txt", ".env.local",
        ".cache/qa/web/main.d.ts", "node_modules/typescript/bin/tsc", ".venv/bin/python",
        "web/vendor/build/three.module.js", "web/city/tile.bin", "web/audio/tracks/song.mp3",
        "build/app", "artifacts/frame.png", "native/rust/target/debug/app",
        "native/godot/.godot/cache", "native/metal/.godot/cache",
        "map.pbf", "terrain.tif", "data.zip", "map.gpkg", "qa/__pycache__/test.pyc",
    )}
    visible = tracked | removed | {Path(p) for p in (
        "src/target/index.ts", "src/new.ts", "tooling/scripts/new.mts",
        "browser-tooling/qa/new.ts", "tests/new.test.mjs", "web/new.js",
    )}
    if Path("score/speech.json") in tracked:
        speech = Path("web/audio/speech")
        for name in json.loads(Path("score/speech.json").read_bytes())["output"]:
            protected.add(speech/name)
            visible.add((speech/name).with_name("new.js"))
            visible.add((speech/name).with_name("unreviewed.mp3"))
    for output in outputs:
        visible.add(output.with_name("unrelated" + output.suffix))
    visible -= outputs
    protected = {git_path(p) for p in protected}
    paths = "".join(f"{p}\0" for p in sorted(protected | visible))
    result = subprocess.run(["git", "check-ignore", "--no-index", "--stdin", "-z"],
                            input=paths, text=True, stdout=subprocess.PIPE)
    if result.returncode != 1:
        result.check_returncode()
    ignored = {Path(p) for p in result.stdout.split("\0") if p}
    for path in sorted(protected - ignored):
        print(f"Missing ignore rule for {path}")
    for path in sorted(visible & ignored):
        print(f"Unexpectedly ignored {path}")
    return int(bool(drift or protected - ignored or visible & ignored))


if __name__ == "__main__":
    raise SystemExit(main())
