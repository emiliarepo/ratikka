"""Offline voice audition. No automatic downloads or publication."""
import argparse
import csv
import hashlib
import json
import re
import subprocess
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / ".local/voices"
S3 = "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/"
PIPER = "https://huggingface.co/rhasspy/piper-voices/resolve/58a8b9408e89ae616f72cdef2df05ebce43aa58d/"
NOTICE = "Encounter voices are AI-generated. Kohtaamisten puhe on tuotettu tekoälyllä. Rösterna är AI-genererade."


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def source(name):
    if name.startswith("s3/"):
        return S3 + name[3:]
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
        if not re.fullmatch("[a-z]+-(fi|en|sv)", key) or key in seen:
            raise ValueError(key)
        seen.add(key)
        row["role"], row["lang"] = key.split("-")
        row["speed"], row["cue"], row["seed"] = float(row["speed"]), float(row["cue"]), int(row["seed"])
        if not (re.fullmatch("[FM][1-5]", row["voice"]) and 0.8 <= row["speed"] <= 1.2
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
        # Keep leading fricatives and word endings even on faster future takes.
        active = np.flatnonzero(np.abs(samples) > peak * 0.003)
        start = max(0, min(int(rate * 0.24), active[0] - int(rate * 0.06)))
        end = max(len(samples) - int(rate * 0.25), active[-1] + int(rate * 0.1))
        samples = samples[start:end]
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


def piper(name, text):
    import numpy as np
    import onnxruntime as ort
    from piper_tts.config import PiperConfig
    from piper_tts.voice import PiperVoice
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    config = PiperConfig.from_dict(json.loads((ROOT / f"{name}.onnx.json").read_text()))
    session = ort.InferenceSession(str(ROOT / f"{name}.onnx"), options, providers=["CPUExecutionProvider"])
    voice = PiperVoice(session, config)
    return np.concatenate([chunk.audio_float_array for chunk in voice.synthesize(text)]), config.sample_rate


def render():
    import numpy as np
    from supertonic import TTS
    tts = TTS(model_dir=ROOT / "s3", auto_download=False, intra_op_num_threads=2, inter_op_num_threads=1)
    rows = lines()
    audition = ROOT / "comparison"
    clips = ROOT / "clips"
    for row in rows:
        np.random.seed(row["seed"])
        audio, _ = tts.synthesize(row["dialogue"], tts.get_voice_style(row["voice"]),
                                  total_steps=10, speed=row["speed"], lang=row["lang"], silence_duration=0.15)
        row.update(save(clips, row["id"], audio, tts.sample_rate))
        row["licence"] = "Supertonic 3 OpenRAIL-M §6 + Attachment A (disclosure required)"
        print(row["id"], row["duration"], flush=True)
    names = "Helsinki. Käpylä, Katajanokka ja Hakaniemi."
    for preset in ["F2", "M3"]:
        np.random.seed(123)
        audio, _ = tts.synthesize(names, tts.get_voice_style(preset), total_steps=10, lang="fi")
        save(audition, preset, audio, tts.sample_rate)
    del tts
    otter = next(row["dialogue"] for row in rows if row["id"] == "otter-en")
    for name in ["fi_FI-harri-medium", "en_US-kristin-medium", "en_US-ljspeech-medium"]:
        save(audition, name, *piper(name, names if name.startswith("fi") else otter))
    sequence = [audition / f"{key}.wav" for key in ["fi_FI-harri-medium", "F2", "M3",
                "en_US-kristin-medium", "en_US-ljspeech-medium"]]
    sequence.extend(clips / f"{row['id']}.wav" for row in rows)
    import soundfile as sf
    montage = []
    for path in sequence:
        audio, rate = sf.read(path)
        montage.extend([np.interp(np.arange(0, len(audio), rate / 44100), np.arange(len(audio)), audio),
                        np.zeros(15435)])
    save(ROOT, "audition", np.concatenate(montage), 44100)
    inventory = dict(notice=NOTICE, sources=digest(HERE / "sources.sha256"), script=digest(HERE / "lines.tsv"),
                     recipe="nice -n 15 .local/voices/env/bin/python score/voices/render.py render", clips=rows)
    (ROOT / "inventory.json").write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["fetch", "verify", "render"])
    action = parser.parse_args().action
    verify(action == "fetch")
    if action == "render":
        render()
