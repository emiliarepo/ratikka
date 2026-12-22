"""Offline voice audition. No automatic downloads or publication."""
import argparse
import csv
from functools import lru_cache
import hashlib
import json
import re
import subprocess
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2] / ".local/voices"
PIPER = "https://huggingface.co/rhasspy/piper-voices/resolve/58a8b9408e89ae616f72cdef2df05ebce43aa58d/"
NOTICE = "RATIKKA · Helsinki"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def source(name):
    key, ext = name.split(".", 1)
    locale, voice, quality = key.split("-")
    file = ext if ext == "MODEL_CARD" else name
    return f"{PIPER}{locale[:2]}/{locale}/{voice}/{quality}/{file}"


def verify(fetch=False):
    for line in (HERE / "sources.sha256").read_text().splitlines():
        expected, name = line.split()
        path = ROOT / name
        if fetch and not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            temp = path.with_suffix(path.suffix + ".part")
            subprocess.run(["curl", "-fsSL", "--retry", "2", source(name), "-o", temp], check=True)
            if digest(temp) != expected:
                raise ValueError(f"Unverified download: {name}")
            temp.replace(path)
        if digest(path) != expected:
            raise ValueError(f"Unexpected source: {name}")


def lines():
    with (HERE / "lines.tsv").open(encoding="utf-8") as stream:
        rows = list(csv.DictReader(stream, delimiter="\t"))
    seen = set()
    for row in rows:
        key = row["id"]
        if not re.fullmatch(r"[a-z]+(?:-[a-z]+)*-(fi|en|sv)", key) or key in seen:
            raise ValueError(key)
        seen.add(key)
        row["role"], row["lang"] = key.rsplit("-", 1)
        row["speed"], row["cue"], row["pitch"] = float(row["speed"]), float(row["cue"]), float(row["pitch"])
        if not (re.fullmatch(row["lang"] + "_[A-Z]{2}-[a-z]+-medium", row["voice"])
                and .9 <= row["pitch"] <= 1.1 and 0.8 <= row["speed"] <= 1.2
                and 0 <= row["cue"] <= 1 and row["dialogue"].strip() and row["subtitle"].strip()):
            raise ValueError(key)
    return rows


def save(folder, key, samples, rate):
    import numpy as np
    folder.mkdir(exist_ok=True)
    samples = np.asarray(samples).flatten()
    peak = np.max(np.abs(samples))
    if not np.isfinite(peak) or peak < 0.0001:
        raise ValueError(key)
    if folder == ROOT / "clips":
        if not 1 <= len(samples) / rate <= 3:
            raise ValueError(f"{key} outside 1–3 s, adjust text or speed")
        gain = min(0.8 / peak, 0.08 / np.sqrt(np.mean(samples ** 2)))
    else:
        gain = 0.7 / peak
    samples = samples * gain
    wav, mp3 = folder / f"{key}.wav", folder / f"{key}.mp3"
    with wave.open(str(wav), "wb") as stream:
        stream.setparams((1, 2, rate, 0, "NONE", ""))
        stream.writeframes((samples * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-threads", "1",
                    "-c:a", "libmp3lame", "-b:a", "96k", "-metadata", f"comment={NOTICE}", mp3], check=True)
    return dict(duration=round(len(samples) / rate, 3), rate=rate, wav=digest(wav), mp3=digest(mp3))


@lru_cache(maxsize=6)
def load_voice(name):
    import onnxruntime as ort
    from piper_tts.config import PiperConfig
    from piper_tts.voice import PiperVoice
    ort.set_seed(1303)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    config = PiperConfig.from_dict(json.loads((ROOT / f"{name}.onnx.json").read_text()))
    session = ort.InferenceSession(str(ROOT / f"{name}.onnx"), options, providers=["CPUExecutionProvider"])
    return PiperVoice(session, config)


def piper(name, text, speed=1., pitch=1., *, announcement=False):
    import numpy as np
    from piper_tts.config import SynthesisConfig
    voice = load_voice(name)
    rate = voice.config.sample_rate
    settings = SynthesisConfig(length_scale=pitch / speed, noise_scale=.45,
                               noise_w_scale=.12 if announcement else .3)
    parts = []
    for chunk in voice.synthesize(text, settings):
        if parts:
            parts.append(np.zeros(round(.09 * rate)))
        parts.append(chunk.audio_float_array)
    samples = np.concatenate(parts)
    if pitch != 1:
        samples = np.interp(np.arange(0, len(samples), pitch), np.arange(len(samples)), samples)
    peak = np.max(np.abs(samples))
    if not np.isfinite(peak) or peak < .001:
        raise ValueError(f"No speech for {text}")
    # Low-level room noise in the source can outlast the name by half a second.
    # Retain soft fricatives on both sides of the voiced region.
    active = np.flatnonzero(abs(samples) > peak * .028)
    samples = samples[max(0, active[0] - round(rate*.095)):active[-1] + round(rate*.115)]
    return samples, rate


def render():
    import numpy as np
    rows = lines()
    clips = ROOT / "clips"
    for row in rows:
        samples, rate = piper(row["voice"], row["dialogue"], row["speed"], row["pitch"])
        if len(samples) < rate:
            samples = np.pad(samples, (0, rate - len(samples)))
        row.update(save(clips, row["id"], samples, rate))
        print(row["id"], row["duration"], flush=True)
    sequence = [clips / f"{row['id']}.wav" for row in rows]
    import soundfile as sf
    montage = []
    for path in sequence:
        audio, rate = sf.read(path)
        montage.extend([np.interp(np.arange(0, len(audio), rate / 44100), np.arange(len(audio)), audio),
                        np.zeros(15435)])
    save(ROOT, "audition", np.concatenate(montage), 44100)
    inventory = dict(notice=NOTICE, sources=digest(HERE / "sources.sha256"), script=digest(HERE / "lines.tsv"),
                     recipe="nice -n 15 .local/voices/env/bin/python media/score/voices/render.py render", clips=rows)
    (ROOT / "inventory.json").write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["fetch", "verify", "render"])
    action = parser.parse_args().action
    verify(action == "fetch")
    if action == "render":
        render()
