"""The game's own waltz as sound for the title and the drawn scenes of the film: the notes of src/play/waltz.ts, the voice of
src/play/sound.ts (a triangle wave with a soft start). No sample and no licence is needed."""
import numpy as np

RATE = 48000
CHORDS = ([45, 52, 60], [48, 55, 64])
LEAD = [57, 64, 60, 59, 64, 62, 57, 64, 60]
ONSETS = [0, 1, 2, 2.5, 3, 4, 5, 5.5, 6]
BEAT = 0.5  # seconds: 120 beats a minute
BEATS = 18  # one dance: cue 3, track 7, answer 6, reveal 2


def note(number, seconds, gain):
    t = np.arange(round(seconds * RATE)) / RATE
    phase = (440 * 2 ** ((number - 69) / 12) * t) % 1
    wave = 2 * np.abs(2 * phase - 1) - 1
    rise = 0.007
    shape = np.where(t < rise, 0.001 * (1000 ** (t / rise)), 0.001 ** ((t - rise) / (seconds - rise)))
    return wave * shape * gain


def tune(seconds):
    """`seconds` of the waltz, one channel, with a highest value of 1."""
    out = np.zeros(round(seconds * RATE) + RATE)

    def play(at, number, length, gain):
        first = round(at * RATE)
        if first < round(seconds * RATE):
            sound = note(number, length, gain)[: len(out) - first]
            out[first:first + len(sound)] += sound

    dance = 0
    while dance * BEATS * BEAT < seconds:
        begin, chord = dance * BEATS * BEAT, CHORDS[dance % 2]
        for beat in range(BEATS):
            accent = beat % 3
            play(begin + beat * BEAT, chord[accent], (0.36 if accent else 0.72) * BEAT, 0.42 if accent else 0.8)
        for start in (3, 10):  # the game plays the melody while the masks move; here it is played again after that
            for number, onset in zip(LEAD, ONSETS):
                if start + onset < BEATS:
                    play(begin + (start + onset) * BEAT, number + (3 if dance % 2 else 0), 0.44 * BEAT, 0.86)
        dance += 1
    out = out[: round(seconds * RATE)]
    return out / np.abs(out).max()
