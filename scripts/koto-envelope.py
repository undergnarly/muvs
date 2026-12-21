"""Bake the dynamics of a full Veiled track for the ink scene."""
from array import array
import hashlib
import math
from pathlib import Path
import statistics
import subprocess
import sys

FPS = 24
RATE = 12000
HOP = RATE // FPS
source = Path(sys.argv[1])
digest = hashlib.sha256(source.read_bytes()).hexdigest()[:12]
names = {
    'e103e04a35e1': 'koto',
    '4aca9d573111': 'veiled',
    '0ca589d1a9b2': 'oud',
    '42f2c8ece092': 'dub',
}
if digest not in names:
    raise ValueError('Expected a full Veiled master')


def energy(low, high):
    data = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(source), '-vn', '-ac', '1', '-ar', str(RATE),
        '-af', f'highpass=f={low},lowpass=f={high}', '-f', 'f32le', 'pipe:1'
    ])
    raw = array('f', data)
    if sys.byteorder != 'little':
        raw.byteswap()
    rms = [math.sqrt(sum(v * v for v in raw[i:i+HOP]) / HOP) for i in range(0, len(raw), HOP)]
    peak = statistics.quantiles(rms, n=100)[98]
    return [min(255, round(255 * (v / peak)**.74)) for v in rms]


bass = energy(32, 117)
strings = energy(530, 3600)
result = Path(__file__).resolve().parents[1] / 'src/components/river' / f'{names[digest]}-{digest}.bin'
result.write_bytes(bytes(value for frame in zip(bass, strings) for value in frame))
print(len(bass), 'frames')
