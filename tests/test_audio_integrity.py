import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'score'))
AUDIO = ROOT/'web'/'audio'
SPEECH = AUDIO/'speech'


def pieces():
    text = (ROOT/'score'/'render.py').read_text()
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
    used = set(re.findall(r"voice:'([^']+)'", (ROOT/'src'/'hetki'/'setpieces.ts').read_text()))
    assert used and used <= roles, used-roles
