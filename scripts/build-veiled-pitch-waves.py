"""Bake the Spectrawave reel scope from the exact four public Veiled MP3s."""

import argparse
import hashlib
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, sosfiltfilt

RATE, FPS, POINTS = 16000, 24, 64
TRACKS = (
    "01-shanti-koto-32a81c058329",
    "02-veiled-d8901b0c9bf2",
    "03-oud-2810-17ae14780b03",
    "04-javanese-dub-a11267a2a093",
)


def bake(source, pitch_period):
    audio = np.frombuffer(subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", str(source), "-vn",
        "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1",
    ]), dtype="<f4")
    band = sosfiltfilt(butter(4, [32, 900], btype="bandpass", fs=RATE, output="sos"), audio)
    radius = round(.07 * RATE)
    padded = np.pad(band, radius * 2)
    frames = int(np.ceil(len(band) * FPS / RATE))
    contour = np.empty((frames, POINTS), dtype=np.uint8)
    for i in range(frames):
        center = round(i * RATE / FPS)
        mid = center + radius * 2
        window = padded[mid - radius:mid + radius]
        period, _ = pitch_period(window, RATE)
        length = 3 * period if period else round(.038 * RATE)
        start = mid - length / 2
        if period:
            base = sosfiltfilt(butter(2, 1.4 * RATE / period, fs=RATE, output="sos"), window)
            crosses = np.flatnonzero((base[:-1] <= 0) & (base[1:] > 0))
            if crosses.size:
                offset = crosses[np.argmin(abs(crosses - (radius - length / 2)))]
                start = mid - radius + offset - base[offset] / (base[offset + 1] - base[offset])
        positions = np.linspace(start, start + length, POINTS)
        index = np.floor(positions).astype(int)
        frac = positions - index
        line = padded[index] * (1 - frac) + padded[index + 1] * frac
        line = gaussian_filter1d(line, .65, mode="nearest")
        gain = 1.12 / max(1, np.max(np.abs(line)) * 1.12 / .94)
        contour[i] = np.rint(128 + 127 * np.clip(line * gain, -.94, .94))
    return struct.pack("<4sHHI", b"PW01", FPS, POINTS, frames) + contour.tobytes()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spectrawave", type=Path, required=True)
    parser.add_argument("--audio-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("public/pitch-waves"))
    args = parser.parse_args()
    sys.path.insert(0, str(args.spectrawave.resolve()))
    from audio import pitch_period

    args.output.mkdir(parents=True, exist_ok=True)
    for stem in TRACKS:
        source = args.audio_dir / f"{stem}.mp3"
        with source.open("rb") as track:
            digest = hashlib.file_digest(track, "sha256").hexdigest()
        if not digest.startswith(stem.rsplit("-", 1)[1]):
            raise ValueError(f"Not the published master: {source.name}")
        data = bake(source, pitch_period)
        (args.output / f"{stem}.pw").write_bytes(data)
        print(stem, len(data), flush=True)


if __name__ == "__main__":
    main()
