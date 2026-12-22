"""Decode the delivered files, including the MP3 gapless trim, without playback."""
import json
from pathlib import Path
import subprocess

from studio import FF, OUT, RATE, measure, np
from render import PIECES


def verify(name):
    path = OUT / (name + '.mp3')
    probe = subprocess.check_output([
        str(Path(FF).with_name('ffprobe')), '-v', 'error', '-of', 'json',
        '-show_entries', 'stream=codec_name,channels,sample_rate,bit_rate:format_tags=title', str(path)])
    info = json.loads(probe)
    assert info['streams'] == [dict(codec_name='mp3', channels=2, sample_rate=str(RATE), bit_rate='160000')]
    assert info['format']['tags']['title'] == PIECES[name][0]
    raw = subprocess.check_output([FF, '-loglevel', 'error', '-i', str(path),
                                   '-f', 'f32le', '-'])
    x = np.frombuffer(raw, '<f4').reshape(-1, 2)
    seconds = len(x)/RATE
    level, span, peak = measure(path)
    correlation = np.corrcoef(x.T)[0,1]
    tail = 20*np.log10(max(1e-8, np.max(np.abs(x[-RATE:]))))
    print(f'{name:6} {seconds:.3f} s  {level:.1f} LUFS  {span:.1f} LU range  '
          f'{peak:.1f} dBTP  stereo r={correlation:.3f}  last second {tail:.1f} dBFS')
    assert 85 <= seconds <= 145 if name in ('menu','dawn') else 75 <= seconds <= 155
    assert abs(level - (-19 if name in ('menu','dawn') else -23)) <= 1
    assert peak < -1 and 0 < correlation < .99 and tail < -60


if __name__ == '__main__':
    for track in PIECES:
        verify(track)
