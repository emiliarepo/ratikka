"""Check the installed tracks against the list in the game, without playback."""
import json
from pathlib import Path
import re
import subprocess

from studio import FF, measure, np

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT/'web/audio/tracks'
TRACKS = {key: (title, int(m)*60+int(s), int(level)) for key, title, m, s, level in re.findall(
    r"^  (\w+):\['([^']+)','(\d+):(\d+)',(-\d+)\]", (ROOT/'src/audio/score.ts').read_text(), re.M)}


def verify(key):
    title, length, loudness = TRACKS[key]
    path = FOLDER/(key+'.mp3')
    info = json.loads(subprocess.check_output([
        str(Path(FF).with_name('ffprobe')), '-v', 'error', '-of', 'json',
        '-show_entries', 'stream=codec_name,channels,sample_rate,bit_rate:format_tags=title', str(path)]))
    stream = info['streams'][0]
    assert (stream['codec_name'], stream['channels'], stream['bit_rate']) == ('mp3', 2, '160000')
    assert info['format']['tags']['title'] == title
    rate = int(stream['sample_rate'])
    x = np.frombuffer(subprocess.check_output([FF, '-loglevel', 'error', '-i', str(path), '-f', 'f32le', '-']), '<f4').reshape(-1, 2)
    seconds = len(x)/rate
    level, span, peak = measure(path)
    correlation = np.corrcoef(x.T)[0, 1]
    tail = 20*np.log10(max(1e-8, np.max(np.abs(x[-rate:]))))
    print(f'{key:9} {seconds:.3f} s  {level:.1f} LUFS  {span:.1f} LU range  '
          f'{peak:.1f} dBTP  stereo r={correlation:.3f}  last second {tail:.1f} dBFS', flush=True)
    assert abs(seconds-length) <= 1 and 75 <= seconds <= 155
    assert abs(level-loudness) <= 1 and peak < -1
    assert 0 < correlation < .99 and tail < -60


if __name__ == '__main__':
    for track in TRACKS:
        verify(track)
