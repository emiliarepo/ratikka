"""Install only the original, verified masters. Rebuild stale sources."""
import hashlib
import json
from pathlib import Path
import shutil
import sys

from studio import master, OUT
from render import PIECES
from check import verify

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT/'web/audio/tracks'


def main():
    FOLDER.mkdir(exist_ok=True,parents=True)
    index = OUT/'take.json'
    known = json.loads(index.read_bytes()) if index.exists() else {}
    composition = hashlib.sha256(b''.join(
        (ROOT/'media/score'/f).read_bytes() for f in ('studio.py','journeys.py','render.py'))).hexdigest()
    outputs = {}
    for key,(title,perform) in PIECES.items():
        name = key+'.mp3'
        source = OUT/name
        if not source.exists() or '--force' in sys.argv or (
                '--verify-cached' not in sys.argv and known.get('composition') != composition):
            master(key,title,perform())
        verify(key)
        outputs[name] = hashlib.sha256(source.read_bytes()).hexdigest()
        shutil.copyfile(source,FOLDER/name)
    index.write_text(json.dumps(dict(composition=composition,output=outputs),indent=2)+'\n')


if __name__ == '__main__':
    main()
