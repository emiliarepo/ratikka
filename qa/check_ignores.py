"""Run from the repository root. Check Git visibility without scanning private inputs."""
import json
import subprocess
from pathlib import Path


def emitted_paths(tracked):
    roots = {"src": Path("web"), "tooling": Path("."), "browser-tooling": Path(".")}
    extensions = {".ts": ".js", ".mts": ".mjs", ".cts": ".cjs"}
    for path in tracked:
        root = path.parts[0]
        if root not in roots or path.suffix not in extensions or path.name.endswith(".d.ts"):
            continue
        output = roots[root] / path.relative_to(root).with_suffix(extensions[path.suffix])
        yield Path("qa/traverse.mjs") if output == Path("qa/traverse.js") else output


def git_path(path):
    # Git tracks a symlink, never a path inside its target.
    for parent in reversed(path.parents):
        if parent.is_symlink():
            return parent
    return path


def main():
    tracked = {Path(p) for p in subprocess.check_output(
        ["git", "ls-files", "-z"], text=True).split("\0") if p}
    outputs = set(emitted_paths(tracked))
    protected = outputs | {Path(p) for p in (
        ".local/reference/ratikka/index.html", ".local/private.txt", ".env.local",
        ".cache/qa/web/main.d.ts", "node_modules/typescript/bin/tsc", ".venv/bin/python",
        "web/vendor/build/three.module.js", "web/city/tile.bin", "web/audio/tracks/song.mp3",
        "build/app", "artifacts/frame.png", "native/rust/target/debug/app",
        "native/godot/.godot/cache", "native/metal/.godot/cache",
        "map.pbf", "terrain.tif", "data.zip", "map.gpkg", "qa/__pycache__/test.pyc",
    )}
    visible = tracked | {Path(p) for p in (
        "src/target/index.ts", "src/new.ts", "tooling/scripts/new.mts",
        "browser-tooling/qa/new.ts", "tests/new.test.mjs", "web/new.js",
    )}
    speech = Path("web/audio/speech")
    for name in json.loads(Path("score/speech.json").read_bytes())["output"]:
        protected.add(speech/name)
        visible.add((speech/name).with_name("new.js"))
    for output in outputs:
        visible.add(output.with_name("unrelated" + output.suffix))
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
    return int(bool(protected - ignored or visible & ignored))


if __name__ == "__main__":
    raise SystemExit(main())
