"""A machine's voice (4c, 3.16.0): Bravo Six's loudspeaker at Checkpoint Bravo saying what's on the screen.

Aviel, 2026-11-28: "maybe the bravo six robot can actually say the words in a robotic voice muffled like the
radio talk". The words are made with espeak-ng (its announcer voice, slow and flat), then made more of a machine:
ring-modulated and stepped down to fewer levels. Written dry to voices/robot/<name>.ogg; `sfx.py` puts each through
the loudspeaker (`loudspeaker_voice`), muffled like the radio's voices.

    python3 tools/audio/robot_voice.py        # needs espeak-ng (apt install espeak-ng), numpy, scipy, ffmpeg
"""
import os, subprocess, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'voices', 'robot')
LINES = {
    # The first sight: the line on the screen, said over the checkpoint.
    'halt_long': 'Halt. Present papers. This is your only warning.',
    # At a fight with it: how it turns up ("A loudspeaker crackles: “Halt. Present papers.”").
    'halt_short': 'Halt. Present papers.',
}


def say(text):
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, 'say.wav')
        subprocess.run(['espeak-ng', '-v', 'en-us+announcer', '-s', '135', '-p', '16', '-g', '9', '-w', path, text], check=True)
        sr, x = wavfile.read(path)
    x = x.astype(float) / 32768
    return resample_poly(x, SR, sr) if sr != SR else x


def tight(x, gap=0.3):
    """No silence before or after, and none longer than `gap` between the words."""
    n = int(0.01 * SR)
    k = len(x) // n
    loud = np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) > np.abs(x).max() * 0.02
    keep, quiet = [], 0
    for i, on in enumerate(loud):
        quiet = 0 if on else quiet + 1
        if on or quiet * 0.01 <= gap:
            keep.append(i)
    idx = np.array(keep)
    idx = idx[(idx >= np.argmax(loud)) & (idx <= len(loud) - 1 - np.argmax(loud[::-1]))]
    return np.concatenate([x[i * n:(i + 1) * n] for i in idx])


def machine(x):
    """More of a machine: a ring at 52 Hz under it, and fewer levels, so it buzzes and grates."""
    t = np.arange(len(x)) / SR
    x = x * (0.6 + 0.4 * np.sin(2 * np.pi * 52 * t))
    x = x / (np.abs(x).max() + 1e-9)
    x = np.round(x * 24) / 24
    return x * 0.9


def write(x, path):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '64k', path], input=pcm, check=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, text in LINES.items():
        y = machine(tight(say(text)))
        write(y, os.path.join(OUT, f'{name}.ogg'))
        print(f'{name}: {len(y) / SR:.2f} s')
