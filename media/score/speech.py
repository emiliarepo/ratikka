"""Install the reviewed announcement and encounter MP3s from private local inputs."""
import hashlib
import json
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parents[2]
LOCK = 'media/score/speech.json'
OUTPUT = 'web/audio/speech'
SOURCES = ('stops/announce.py', 'stops/readings.json', 'stops/clear.py',
           'stops/clearassets.json', 'voices/render.py',
           'voices/lines.tsv', 'voices/sources.sha256')
FIELDS = {
    'stops': ('id', 'codes', 'fi', 'sv', 'duration'),
    'voices': ('id', 'role', 'lang', 'dialogue', 'subtitle', 'cue', 'duration'),
}


def local(path):
    if path.resolve() != path or not path.is_file():
        raise ValueError(f'Missing or unsafe speech file {path}')
    return path.read_bytes()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def candidate(root):
    index = {'version': 1}
    files = {}
    for group, fields in FIELDS.items():
        folder = root/'.local'/group
        inventory = 'manifest.json' if group == 'stops' else 'inventory.json'
        clips = json.loads(local(folder/inventory))['clips']
        index[group] = [{key: clip[key] for key in fields} for clip in clips]
        for clip in clips:
            ident = clip['id']
            if not re.fullmatch(r'[A-Z][0-9]{4}' if group == 'stops' else r'[a-z]+(?:-[a-z]+)*-(fi|en|sv)', ident):
                raise ValueError(f'Unsafe speech ID {ident}')
            path = f'clips/{ident}.mp3'
            name = f'{group}/{ident}.mp3'
            if name in files or clip.get('path', path) != path:
                raise ValueError(f'Unexpected speech path {name}')
            data = local(folder/path)
            if digest(data) != clip['sha256' if group == 'stops' else 'mp3']:
                raise ValueError(f'Unverified speech input {name}')
            files[name] = data
    files['index.json'] = (json.dumps(index, ensure_ascii=False, separators=(',', ':'))+'\n').encode()
    return files


def review(root):
    files = candidate(root)
    return {
        'sources': {name: digest(local(root/'media/score'/name)) for name in SOURCES},
        'output': {name: digest(data) for name, data in sorted(files.items())},
    }


def install(root):
    files = candidate(root)
    lock = json.loads(local(root/LOCK))
    for name in SOURCES:
        if digest(local(root/'media/score'/name)) != lock['sources'][name]:
            raise ValueError(f'Speech source changed {name}')
    if {name: digest(data) for name, data in files.items()} != lock['output']:
        raise ValueError('Speech differs from the reviewed release.')
    for name in files:
        target = root/OUTPUT/name
        if target.resolve() != target or target.is_symlink():
            raise ValueError(f'Unsafe speech destination {target}')
    for name, data in files.items():
        target = root/OUTPUT/name
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
            tmp.write(data)
        Path(tmp.name).replace(target)
    print(f'Installed {len(files)-1} reviewed MP3s and {OUTPUT}/index.json')


if __name__ == '__main__':
    install(ROOT)
