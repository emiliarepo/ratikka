import gzip
import hashlib
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'media/score'))
AUDIO = ROOT/'web'/'audio'
SPEECH = AUDIO/'speech'


def pieces():
    text = (ROOT/'media/score'/'render.py').read_text()
    block = re.search(r'PIECES = \{(.*?)\n\}', text, re.S).group(1)
    return re.findall(r"^\s*'(\w+)':", block, re.M)


def index():
    return json.loads((SPEECH/'index.json').read_text())


def test_all_score_pieces_are_rendered_tracks():
    names = pieces()
    assert len(names) == 11
    for name in names:
        track = AUDIO/'tracks'/f'{name}.mp3'
        assert track.is_file() and track.stat().st_size > 0, track


def test_speech_index_clips_exist():
    data = index()
    assert data['stops'] and data['voices']
    for clip in data['stops']:
        assert (SPEECH/'stops'/f"{clip['id']}.mp3").stat().st_size > 0, clip['id']
    for clip in data['voices']:
        assert (SPEECH/'voices'/f"{clip['id']}.mp3").stat().st_size > 0, clip['id']


def test_setpiece_voice_roles_have_clips():
    roles = {clip['role'] for clip in index()['voices']}
    used = set(re.findall(r"voice:'([^']+)'", (ROOT/'src'/'life'/'encounters'/'setpieces.ts').read_text()))
    assert used and used <= roles, used-roles


def test_speech_lock_matches_index_clips():
    lock_path = ROOT/'media/score'/'speech.json'
    if not lock_path.is_file():
        return
    lock = json.loads(lock_path.read_text())
    output = lock.get('output', {})
    data = index()
    expected = {f"stops/{c['id']}.mp3" for c in data['stops']} | {f"voices/{c['id']}.mp3" for c in data['voices']}
    locked = {k for k in output if k.endswith('.mp3')}
    missing = expected - locked
    assert not missing, f"Clips missing from media/score/speech.json lock: {sorted(missing)[:5]}"


def test_bilingual_stop_codes_are_unique_and_in_the_exact_city():
    by_code = {}
    for clip in index()['stops']:
        assert 1.15 < clip['duration'] < 8
        assert clip['fi'] and clip['sv']
        for code in clip['codes']:
            assert re.fullmatch(r'[A-Z][0-9]{4}', code) and code not in by_code, code
            by_code[code] = (clip['fi'], clip['sv'])
    if directory := os.environ.get('RATIKKA_GEOMETRY_DIR'):
        city = Path(directory)
        with gzip.open(city/'paths.rc') as f:
            tram = {s['code']: (s['name'], s['name_sv'])
                    for route in json.load(f)['routes'].values() for s in route['stops']}
        with gzip.open(city/'metro.rc') as f:
            metro = json.load(f)
        station = {s['id']: (s['fi'], s['sv']) for s in metro['stations']}
        platforms = {s['code']: station[s['station']]
                     for direction in metro['directions'] for s in direction['stops']}
        assert len(tram) == 363 and len(platforms) == 32
        assert by_code == tram | platforms


def test_speech_bytes_match_exact_lock():
    output = json.loads((ROOT/'media/score'/'speech.json').read_text())['output']
    for name, digest in output.items():
        assert hashlib.sha256((SPEECH/name).read_bytes()).hexdigest() == digest, name
