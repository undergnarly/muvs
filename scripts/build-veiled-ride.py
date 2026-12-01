"""Generate the ride envelopes from the exact 32-bar MP3s used by /game3."""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d

RATE = 44100
BEAT_SAMPLES = RATE * 60 // 140
HOP = BEAT_SAMPLES // 4
POINTS = 32 * 4 * 4
WINDOW = 4096
TRACKS = (
    ("shanti-koto", "Shanti Koto"),
    ("veiled", "Veiled"),
    ("oud-2810", "Oud 2810"),
    ("javanese-dub", "Javanese Dub"),
)


def to_bytes(values, smooth):
    values = gaussian_filter1d(np.log1p(values), smooth, mode="nearest")
    low, high = np.percentile(values, [7, 95])
    scaled = np.clip((values - low) / max(high - low, 1e-6), 0, 1)
    return np.rint(scaled * 255).astype(int).tolist()


def analyze(path):
    pcm = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
        "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1",
    ])
    samples = np.frombuffer(pcm, dtype="<f4")
    if len(samples) != HOP * POINTS:
        raise ValueError(f"{path.name}: expected {HOP * POINTS} samples, got {len(samples)}")
    padded = np.pad(samples, WINDOW // 2, mode="edge")
    frames = np.lib.stride_tricks.sliding_window_view(padded, WINDOW)[::HOP]
    spectra = np.abs(np.fft.rfft(frames * np.hanning(WINDOW), axis=1)) ** 2
    freq = np.fft.rfftfreq(WINDOW, 1 / RATE)

    def band(low, high):
        return np.sqrt(spectra[:, (freq >= low) & (freq < high)].sum(axis=1))

    return {
        "body": to_bytes(band(32, 8000), 4),
        "bass": to_bytes(band(32, 165), 5),
        "mid": to_bytes(band(165, 2400), 5),
        "air": to_bytes(band(2400, 12500), 1),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("clips", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    tracks = []
    for slug, title in TRACKS:
        path = args.clips / f"{slug}.mp3"
        tracks.append({
            "slug": slug,
            "title": title,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            **analyze(path),
        })
    args.destination.parent.mkdir(parents=True, exist_ok=True)
    args.destination.write_text(json.dumps({"tracks": tracks}, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
