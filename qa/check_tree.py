"""Refuse local caches, old-game blobs and large generated payloads in outgoing commits."""
import subprocess
import sys
from pathlib import Path

def git(*args):
    return subprocess.check_output(["git", *args])

def check(ref):
    blocked = {".local", ".openai", "dist", "node_modules", ".venv", "build", "artifacts",
               "web/city", "web/vendor", "reference", "raw"}
    suffixes = (".zip", ".pbf", ".tif", ".gpkg", ".mp3", ".wasm", ".pyc")
    reference = Path(".local/reference/ratikka")
    original = {git("hash-object", "--no-filters", str(p)).decode().strip()
                for p in reference.rglob("*") if p.is_file()}
    files = 0
    for row in git("ls-tree", "-r", "-z", "-l", ref).decode().split("\0"):
        if not row:
            continue
        attributes, name = row.split("\t", 1)
        mode, kind, digest, size = attributes.split()
        is_audio = (name.startswith("web/audio/") and
                    name.lower().endswith((".mp3", ".ogg", ".opus", ".json")) and
                    int(size) <= 5_000_000)
        if (kind != "blob" or mode == "120000" or digest in original or
                (not is_audio and (int(size) > 2_000_000 or name.lower().endswith(suffixes))) or
                any(name == p or name.startswith(p+"/") for p in blocked) or
                any(part.startswith(".env") for part in Path(name).parts)):
            raise SystemExit(f"Review blocked file in {ref}: {name}")
        files += 1
    print(f"{ref}: verified {files} files against path rules and {len(original)} local reference blobs")

if __name__ == "__main__":
    for rev in sys.argv[1:] or ["HEAD"]:
        check(rev)
