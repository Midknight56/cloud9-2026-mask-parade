"""Builds the Mask Parade film from the takes made by capture.mjs.

    python docs/film/assemble.py <films folder>

Cuts between the recorded pages (game, second screen, operator page) and the drawn scenes, moves the camera with one slow zoom
at most in each shot, burns in the captions and writes the exact .srt from the same times. The game's own sound is kept, and
the game's own waltz plays under the drawn scenes. The voice is added afterwards with a free text to speech model.
"""
import bisect
import json
import re
import shutil
import subprocess
import sys
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import ImageFont

from tune import RATE, tune

if len(sys.argv) < 2:
    sys.exit("Usage: python docs/film/assemble.py <films folder>")
OUT = Path(sys.argv[1]).resolve()
REPO = Path(__file__).resolve().parents[2]
FFMPEG = shutil.which("ffmpeg") or sys.exit("ffmpeg is not on the PATH")
FPS = 30
data = json.loads((OUT / "marks.json").read_text())
M = data["mark"]
shots = []  # name, source, first second in the take, seconds, zoom (starts after, size, x and y of the point in the middle), hold (after, seconds)


def run(*args):
    subprocess.run([FFMPEG, "-v", "error", "-nostdin", "-y", *map(str, args)], check=True, cwd=OUT)


def shot(name, source, start, seconds, zoom=None, hold=None):
    """A hold shows one picture for some seconds, so that a viewer can read what the game shows for one second."""
    shots.append((name, source, start, round(seconds * FPS) / FPS, zoom, hold))


def film_time(name, take_time=None, after=0.0):
    """When the film shows this moment of the take. Without a take time: the start of the shot."""
    begin = 0.0
    for label, _, start, seconds, *_ in shots:
        if label == name:
            return begin + (take_time - start if take_time is not None else 0) + after
        begin += seconds
    raise KeyError(name)


# One run: the curtain takes 2 seconds, then come six dances of 9 seconds (lantern 1.5, tracking 3.5, answer 3, result 1).
V1, V2 = M["v1"], M["v2"]
WRONG = M["v2-reveal2"]
shot("story", "story", M["story"], 9.6)
shot("run", "game", V1 - 8.9, 8.9 + 29.0)                                        # the title, the start and dances 1 to 3
shot("last", "game", V1 + 47.0, M["r1"] - V1 - 47.0 + 0.6)                       # dance 6
shot("result", "game", M["r1"] + 0.6, 3.7, (0.2, 1.55, 1.0, 0.5))                 # the result card stands at the right
shot("initials", "game", M["r1"] + 4.3, M["saved"] + 1.9 - M["r1"] - 4.3, (0.1, 1.6, 0.0, 1.0))  # the box for the initials: lower left
shot("board", "board", M["saved"] - 1.2, 4.2, (0.3, 1.45, 0.5, 0.48))
shot("phone", "phone", M["phone"], 6.4)
shot("next", "game", V2 - 1.5, 4.6)
shot("wrong", "game", WRONG - 5.2, 5.2 + 0.5 + 2.2, None, (5.2 + 0.45, 2.2))      # dance 2 of the next guest, and what the game says about it
shot("ranks", "board", M["r2"] - 0.4, 4.4, (0.3, 1.45, 0.5, 0.48))
shot("reset", "game", M["reset"] - 2.1, 4.6)
shot("practice", "game", M["practice-marks"] - 3.6, 7.2)
shot("staff", "staff", M["staff"] + 0.9, 4.75, (0.0, 1.6, 0.5, 0.5), (1.32, 1.5))  # the typed PIN stands for a second and a half
shot("cleared", "board", M["cleared"] + 0.25, 2.5, (0.0, 1.45, 0.5, 0.48))        # the second screen after it: no name is left
shot("fair", "fair", M["fair"], 9.8)
shot("offline", "offline", M["offline"], 10.8)
shot("outside", "outside", M["outside"], 6.4)
shot("tools", "tools", M["tools"], 11.6)
shot("fault", "fault", M["fault"], 6.6)
shot("fixed", "fixed", M["fixed"], 6.0)
shot("close", "game", M["title"] + 0.6, 5.0)
total = sum(s[3] for s in shots)

T = film_time
captions = [  # from, to, words. The words between stars are in the gold of the game.
    (0.0, 4.7, "A study from 1988: can you follow *five of ten moving dots*?"),
    (4.8, 9.5, "A mind that jumps would get 40 percent at most. *People got 87*."),
    (T("run"), T("run") + 4.8, "Mask Parade turns that test into *a one minute game* for a Cloud9 booth."),
    (T("run") + 4.8, T("run", V1 + 0.7), "A guest has one minute, so the game must *explain itself at once*."),
    (T("run", V1 + 1.4), T("run", V1 + 6.4), "The lantern shows *who to follow*. Then the masks change places."),
    (T("run", V1 + 6.8), T("run", V1 + 10.2), "Where did your dancer stop? *Pick the number*."),
    (T("run", V1 + 10.2), T("run", V1 + 16.2), "Each dancer you find scores 100. A fast right answer adds *up to 50*."),
    (T("run", V1 + 19.9), T("run", V1 + 24.4), "From the third dance on, you follow *two lanterns*."),
    (T("run", V1 + 24.9), T("run", V1 + 28.9), "Press the dancer *or the number*. Both count."),
    (T("last") + 0.2, T("last") + 4.8, "The last dance hides two lanterns *among six masks*."),
    (T("result") - 0.5, T("initials"), "The result: *ten of ten lanterns*, the points and the daily rank."),
    (T("initials"), T("board"), "Top ten? *Type your initials* and press Enter."),
    (T("board"), T("phone"), "The crowd sees it at once on *the second screen*."),
    (T("phone") + 0.1, T("next"), "The QR code *holds the whole result*. A phone opens it with no app."),
    (T("next") + 0.1, T("next") + 4.5, "The next guest presses start, and *begins at zero*."),
    (T("wrong") + 2.6, T("ranks"), "This guest picks a wrong mask: *0 points* for this dance."),
    (T("ranks") + 0.1, T("reset"), "The board ranks *both guests* by points."),
    (T("reset") + 0.1, T("practice"), "Nobody there? The title comes back *after 15 seconds*."),
    (T("practice") + 0.1, T("practice") + 4.6, "*Practice* is slower, and it is not ranked."),
    (T("staff") + 0.3, T("fair") - 0.2, "Staff type a PIN, and *the board is empty again*."),
    (T("fair") + 0.1, T("fair") + 5.5, "Is it fair? The code walks *all 1,232 variants* of the dances."),
    (T("fair") + 5.5, T("offline"), "The start gives no hint: *each number is equally likely* at the end."),
    (T("offline") + 0.1, T("offline") + 5.45, "One PC runs both screens. This recording made *0 requests to the internet*."),
    (T("offline") + 5.45, T("outside"), "{passed} of {rows} checks pass. One of them plays *100 guests in a row*."),
    (T("outside") + 0.1, T("tools"), "A public table lists how much a QR code can hold. *Ours match, 10 of 10*."),
    (T("tools") + 0.1, T("tools") + 6.6, "{tasks} task files went to *Junie*, and it reviewed the code {reviews} times. *WebStorm* read the source."),
    (T("tools") + 6.6, T("fault"), "With every test green, *JetBrains Air* still found four real faults."),
    (T("fault") + 0.1, T("fixed"), "One of the four: a guest pressed Enter, and *the initials were lost*."),
    (T("fixed") + 0.1, T("close"), "Now *Enter saves*. The new test failed first, and it passes now."),
    (T("close") + 0.1, total, "Mask Parade: *follow the lantern*, find the mask, next guest."),
]
rows = [r for r in (REPO / "docs" / "JETBRAINS-LOG.md").read_text(encoding="utf-8").splitlines()
        if r.startswith("| 2026") and not re.search("read only the loose fault report|nothing to read", r)]  # a run that read no code does not count
count = {"tasks": sum("| Junie task (" in r for r in rows), "reviews": sum("| Junie review (" in r for r in rows)}
tests = [r["status"] for r in json.loads((REPO / "docs" / "e2e-results.json").read_text(encoding="utf-8"))]
count |= {"passed": tests.count("PASS"), "rows": len(tests)}
captions = [(a, b, text.format(**count)) for a, b, text in captions]
SIZE = 46
(OUT / "fonts").mkdir(exist_ok=True)
face = TTFont(REPO / "src" / "fonts" / "Rajdhani-700.woff2")  # the captions use the game's own letters. The caption maker reads no .woff2
face.flavor = None
face.save(OUT / "fonts" / "Rajdhani-700.ttf")
letters = ImageFont.truetype(str(OUT / "fonts" / "Rajdhani-700.ttf"), SIZE)
assert letters.getname() == ("Rajdhani", "Bold"), letters.getname()
for (a, b, text), after in zip(captions, captions[1:] + [(total + 1, 0, "")]):
    assert a < b <= after[0] + 1e-6, ("caption times", text)
    assert letters.getlength(text.replace("*", "")) < 1800, ("too wide", text)


def clip(item):
    """One shot: the page as 90 percent of the frame, over a dark, soft copy of itself. The captions stand in the free band below."""
    number, (name, source, start, seconds, zoom, hold) = item
    listed = json.loads((OUT / f"{source}.frames.json").read_text())["frames"]
    times, files = [t for t, _ in listed], [f for _, f in listed]
    ticks = round(seconds * FPS)
    lines = []
    for i in range(ticks + 1):
        t = i / FPS if number else max(i / FPS, 0.5)  # the film does not open on an empty picture
        if hold and t > hold[0]:
            t = max(hold[0], t - hold[1])
        k = max(0, bisect.bisect_right(times, start + t) - 1)
        lines.append(f"file 'frames/{source}/{files[k]}'" + (f"\nduration {1 / FPS:.6f}" if i < ticks else ""))
    (OUT / f"shot{number:02d}.txt").write_text("\n".join(lines))
    front = "scale=1728:972:flags=lanczos"
    if zoom:
        at, size, x, y = zoom
        ease = f"st(0,clip((on/{FPS}-{at})/0.9,0,1));1+{size - 1:.3f}*ld(0)*ld(0)*(3-2*ld(0))"
        front = (f"scale=3456:1944:flags=lanczos,zoompan=z='{ease}':x='clip({x}*iw-iw/zoom/2,0,iw-iw/zoom)':y='clip({y}*ih-ih/zoom/2,0,ih-ih/zoom)'"
                 f":d=1:s=1728x972:fps={FPS}")
    graph = (f"[0:v]fps={FPS},split[a][b];[b]scale=480:270,boxblur=12:2,scale=1920:1080,eq=brightness=-0.10:saturation=0.9[soft];"
             f"[a]{front}[page];[soft][page]overlay=96:10,format=yuv420p[out]")
    # The last listed picture has no time of its own and would add one picture to every shot. The picture count stops that.
    run("-f", "concat", "-safe", "0", "-i", f"shot{number:02d}.txt", "-filter_complex", graph, "-map", "[out]", "-frames:v", ticks,
        "-c:v", "libx264", "-crf", "15", "-preset", "veryfast", "-an", f"shot{number:02d}.mp4")


with ThreadPoolExecutor(4) as pool:
    list(pool.map(clip, enumerate(shots)))
(OUT / "concat.txt").write_text("\n".join(f"file 'shot{n:02d}.mp4'" for n in range(len(shots))))
run("-f", "concat", "-safe", "0", "-i", "concat.txt", "-c", "copy", "silent.mp4")

# The sound: the game where the game is on the screen, the game's waltz under the title and the drawn scenes.
raw = subprocess.run([FFMPEG, "-v", "error", "-i", "game.webm", "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"], cwd=OUT, capture_output=True, check=True).stdout
game = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)
bed = np.zeros((round(total * RATE), 2), dtype="float64")


def lay(sound, begin, gain, fade):
    """Puts a sound into the film at `begin` seconds, with a soft start and end."""
    first = round(begin * RATE)
    sound = np.array(sound[: len(bed) - first], dtype="float64")
    n = min(round(fade * RATE), len(sound) // 2)
    ramp = np.linspace(0, 1, n)[:, None]
    sound[:n] *= ramp
    sound[len(sound) - n:] *= ramp[::-1]
    bed[first:first + len(sound)] += sound * gain


loud = np.abs(game).max()
for name, source, start, seconds, _, hold in shots:
    if name == "close" or source not in ("game", "board"):
        continue
    first = round((start - M["sound"]) * RATE)
    lay(game[max(0, first): first + round((hold[0] + 0.4 if hold else seconds) * RATE)], film_time(name), 0.5 / loud, 0.06)
music = np.repeat(tune(total)[:, None], 2, axis=1)
for begin, end in ((0.0, T("run", V1 + 0.4)), (T("phone"), T("next", V2 + 0.4)), (T("staff"), total)):
    lay(music[round(begin * RATE): round(end * RATE)], begin, 0.16, 0.7)
with wave.open(str(OUT / "bed.wav"), "wb") as out:
    out.setnchannels(2)
    out.setsampwidth(2)
    out.setframerate(RATE)
    out.writeframes((np.clip(bed, -1, 1) * 32767).astype("<i2").tobytes())


def clock(t, comma):
    whole = round(t * 1000)
    text = f"{whole // 3600000:02d}:{whole // 60000 % 60:02d}:{whole // 1000 % 60:02d}"
    return f"{text},{whole % 1000:03d}" if comma else f"{text[1:]}.{whole % 1000 // 10:02d}"


(OUT / "film.srt").write_text("\n\n".join(f"{i}\n{clock(a, True)} --> {clock(b - 0.05, True)}\n{text.replace('*', '')}" for i, (a, b, text) in enumerate(captions, 1)) + "\n", encoding="utf-8")
head = ("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\n\n[V4+ Styles]\n"
        "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n"
        f"Style: Cap,Rajdhani,{round(SIZE * 1.28)},&H00FFFFFF,&H00FFFFFF,&H001A0B07,&H001A0B07,-1,0,0,0,100,100,0,0,1,5,0,2,40,40,18,1\n\n"
        "[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n")
key = lambda text: re.sub(r"\*(.+?)\*", r"{\\c&H4EC1F2&}\1{\\c&HFFFFFF&}", text)
(OUT / "film.ass").write_text(head + "".join(f"Dialogue: 0,{clock(a, False)},{clock(b - 0.05, False)},Cap,,0,0,0,,{key(text)}\n" for a, b, text in captions), encoding="utf-8")
name = "mask-parade-silent-voice.mp4"
run("-i", "silent.mp4", "-i", "bed.wav", "-vf", "ass=film.ass:fontsdir=fonts", "-af", "loudnorm=I=-25:TP=-4:LRA=9,aresample=48000", "-c:v", "libx264", "-crf", "17", "-preset", "medium",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", f"{total:.6f}", "-movflags", "+faststart", name)
for part in OUT.glob("shot??.*"):
    part.unlink()
(OUT / "times.json").write_text(json.dumps({s[0]: round(film_time(s[0]), 2) for s in shots}, indent=1))
print(json.dumps({"seconds": round(total, 2), "film": name, "captions": len(captions), **count, "phone": round(T("phone"), 1)}))
