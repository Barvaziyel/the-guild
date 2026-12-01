"""Haven's broadcast (3.17.0, step 5): the woman's voice on the air, recorded for the game on 2026-11-28.

    python3 tools/audio/broadcast_voice.py <the recording, broadcast.aac>

One take of each line, in the order of the script (`HAVEN_ON_AIR` in src/engine/content/haven.ts), then the ten
names one by one, then the last two lines. As hard to follow as a crew's radio: a station far off, only what a
receiver keeps (about 680-1,100 Hz), driven hard, swelling and fading, with dropouts. It writes
voices/broadcast/<id>.ogg, mono, for sfx.py to put the static and the carrier's hum round:

- `line_1` ... `line_4`, `names`, `after_1`, `after_2`: the lines;
- `name_<name>`: each name, lower case;
- `water`: "clean water", cut from line 2 and much further off, for the first week's hint at night.

The recording itself isn't kept in the repo. Then `python3 tools/audio/build.py sfx`. Needs numpy, scipy, ffmpeg.
"""
import os, subprocess, sys
import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, sosfilt

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'voices', 'broadcast')

# Where each is in the recording (seconds), found from its pauses.
CUTS = {
    'line_1': (0.72, 1.72),
    'line_2': (2.38, 7.46),
    'line_3': (8.96, 11.54),
    'line_4': (12.78, 15.02),
    'names': (18.12, 20.38),
    'name_ruth': (21.52, 22.20),
    'name_maya': (23.04, 23.78),
    'name_elena': (24.60, 25.36),
    'name_abigail': (26.10, 26.96),
    'name_nora': (27.72, 28.44),
    'name_daniel': (29.52, 30.30),
    'name_tomas': (31.22, 32.04),
    'name_samuel': (32.80, 33.74),
    'name_marcus': (34.56, 35.46),
    'name_eli': (36.08, 36.76),
    'after_1': (38.04, 40.36),
    'after_2': (40.80, 42.82),
    # "clean water", from line 2.
    'water': (3.80, 4.70),
}


def sos(kind, hz, order):
    return butter(order, hz, kind, fs=SR, output='sos')


def read(path):
    pcm = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(pcm, dtype='<f4').astype(float)


def gate(x):
    """Quiet the room under the words, and fade in and out."""
    n = int(0.02 * SR)
    k = len(x) // n
    e = 20 * np.log10(np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-9)
    g = np.repeat(np.clip((e - (e.max() - 42)) / 12, 0, 1), n)
    g = np.concatenate([g, np.full(len(x) - len(g), g[-1])])
    x = x * uniform_filter1d(g, int(0.03 * SR))
    f = int(0.03 * SR)
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    return x


def on_air(x, rng, far=False):
    """Through a receiver: a narrow band of what it keeps, driven hard, swelling and fading with the air, and
    dropping out for a moment two or three times a second. Aviel (2026-12-01) asked for "a bit more muffled, harder
    to understand", heard five levels, and picked the most muffled."""
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * 0.12
    lo, hi, drive, flutter, drops = (520, 1500, 6.0, 0.55, 0.0) if far else (680, 1100, 10.0, 0.75, 2.6)
    y = sosfilt(sos('high', lo, 4), x)
    y = sosfilt(sos('low', hi, 8), y)
    y = np.tanh(y * drive)
    y = sosfilt(butter(3, [lo, hi * 1.15], 'band', fs=SR, output='sos'), y)
    d = len(y) / SR
    t = np.arange(len(y)) / SR
    pts = max(4, int(d * 6))
    y *= np.interp(t, np.linspace(0, d, pts), rng.uniform(1 - flutter, 1, pts))
    for _ in range(int(round(drops * d))):
        c, w = rng.uniform(0.1, d - 0.1), rng.uniform(0.05, 0.12)
        y *= 1 - 0.7 * np.exp(-((t - c) / w) ** 6)
    return y / (np.abs(y).max() + 1e-9) * 0.9


def write(x, path):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0',
                    '-c:a', 'libopus', '-b:a', '48k', path], input=pcm, check=True)


if __name__ == '__main__':
    src = read(sys.argv[1])
    os.makedirs(OUT, exist_ok=True)
    for name, (a, b) in CUTS.items():
        rng = np.random.default_rng(sum(map(ord, name)))
        x = gate(src[int(a * SR):int(b * SR)].copy())
        y = on_air(x, rng, far=name == 'water')
        write(y, os.path.join(OUT, f'{name}.ogg'))
        print(f'{name}: {len(y) / SR:.2f} s')
