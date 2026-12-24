"""Builds the Mask Parade film from the takes made by capture.mjs.

    python docs/film/assemble.py <films folder>

Cuts between the recorded pages (game, second screen, playbill page, repo files), keeps the game's own sound in step
with every cut, burns in captions (ASS, real 1920 x 1080 pixels) and writes the exact .srt from the same times.
The voice is added afterwards with a free text to speech model. Run from the repo root.
"""
import bisect
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

if len(sys.argv) < 2:
    sys.exit("Usage: python docs/film/assemble.py <films folder>")
OUT = Path(sys.argv[1])
REPO = Path(__file__).resolve().parents[2]
FFMPEG = shutil.which("ffmpeg") or sys.exit("ffmpeg is not on the PATH")
FPS = 30
marks = json.loads((OUT / "marks.json").read_text())
T0 = marks["t0"]
M = marks["mark"]


def run(*args):
    subprocess.run([FFMPEG, "-v", "error", "-y", *map(str, args)], check=True)


def frames(name):
    data = json.loads((OUT / f"{name}.frames.json").read_text())["frames"]
    return [t for t, _ in data], [f for _, f in data]


def clip(name, start_abs, seconds, label):
    times, files = frames(name)
    folder = OUT / "frames" / name
    listing = OUT / f"{label}.txt"
    lines = []
    for i in range(round(seconds * FPS)):
        k = max(0, bisect.bisect_right(times, start_abs + i / FPS) - 1)
        lines.append(f"file '{(folder / files[k]).as_posix()}'\nduration {1 / FPS:.6f}")
    lines.append(f"file '{(folder / files[max(0, bisect.bisect_right(times, start_abs + seconds) - 1)]).as_posix()}'")
    listing.write_text("\n".join(lines))
    target = OUT / f"{label}.mp4"
    if os.environ.get("REUSE") and target.exists():
        listing.unlink()
        return target
    # The last listed frame has no duration of its own and would add one frame to every clip (0.033 s per cut, 0.47 s over
    # the film), so the picture would drift behind the captions, the voice and the game sound. The frame count fixes that.
    run("-f", "concat", "-safe", "0", "-i", listing, "-vf", f"fps={FPS},scale=1920:1080,format=yuv420p", "-frames:v", round(seconds * FPS), "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-an", target)
    listing.unlink()
    return target


def audio_slice(a, b, label):
    """The game sound between a and b seconds of the first take, padded with silence to exactly b - a."""
    target = OUT / f"{label}.wav"
    run("-i", OUT / "game.webm", "-ss", f"{a:.3f}", "-t", f"{b - a:.3f}", "-af", f"apad=whole_dur={b - a:.3f}", "-ar", "48000", "-ac", "2", target)
    return target


v1, v2 = M["v1-start"], M["v2-start"]
# (label, picture source, start in take seconds, end in take seconds, has game sound)
cuts = [
    ("a1", "game", v1 + 0.0 - 1.0, v1 + 38.0, True),      # the lobby, the curtain and the first three dances of visitor 1
    ("a2", "game", v1 + 50.0, v1 + 64.0, True),           # the last dance, the playbill and the initials, up to just before the screen resets
    ("a3", "board1", v1 + 61.0, v1 + 65.0, True),          # the second screen marquee
    ("a4", "card", M["card-open"], M["card-open"] + 5.0, True),   # the playbill page opened from the QR link
    ("a5", "game", v2 - 1.0, v2 + 20.0, True),            # visitor 2, back to back
    ("a6", "game", v2 + 47.0, v2 + 59.0, True),           # the last dance and the playbill of visitor 2
    ("a7", "board2", v2 + 59.0, v2 + 64.4, True),          # the marquee ranks both guests
    ("a8", "game", M["practice"], M["practice"] + 9.0, True),  # slow practice
]
viewer = [("v-e2e", 10), ("v-outside", 6), ("v-task", 5.5), ("v-log", 5), ("v-guidelines", 4), ("v-air", 6.5), ("v-webstorm", 5.5)]

parts, sounds, cum, pos = [], [], {}, 0.0
for label, source, a, b, _ in cuts:
    parts.append(clip(source, T0 + a, b - a, label))
    sounds.append(audio_slice(a, b, label))
    cum[label] = (pos, pos + (b - a)); pos += b - a
for name, seconds in viewer:
    times, _ = frames(name)
    parts.append(clip(name, times[0] + 0.15, seconds, name))
    run("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", seconds, OUT / f"{name}.wav")
    sounds.append(OUT / f"{name}.wav")
    cum[name] = (pos, pos + seconds); pos += seconds
parts.append(clip("game", T0 + v1 - 1.0, 8.0, "close"))
run("-i", OUT / "game.webm", "-ss", f"{v1 - 1.0:.3f}", "-t", "8", "-af", "apad=whole_dur=8.000", "-ar", "48000", "-ac", "2", OUT / "close.wav")
sounds.append(OUT / "close.wav")
cum["close"] = (pos, pos + 8.0); pos += 8.0
total = pos

(OUT / "concat.txt").write_text("\n".join(f"file '{p.as_posix()}'" for p in parts))
run("-f", "concat", "-safe", "0", "-i", OUT / "concat.txt", "-c", "copy", OUT / "silent.mp4")
(OUT / "sounds.txt").write_text("\n".join(f"file '{p.as_posix()}'" for p in sounds))
run("-f", "concat", "-safe", "0", "-i", OUT / "sounds.txt", "-af", f"loudnorm=I=-20:TP=-2:LRA=9,apad=whole_dur={total:.3f}", "-t", f"{total:.3f}", OUT / "sound.wav")

log = (REPO / "docs" / "JETBRAINS-LOG.md").read_text(encoding="utf-8")
rows = [row for row in log.splitlines() if row.startswith("| 2026") and "read only the loose fault report" not in row and "nothing to read" not in row]  # a run that read no code does not count
tasks = sum("| Junie task (" in row for row in rows)
reviews = sum("| Junie review (" in row for row in rows)
e2e = json.loads((REPO / "docs" / "e2e-results.json").read_text(encoding="utf-8"))
rows = e2e["rows"] if isinstance(e2e, dict) and "rows" in e2e else e2e
ok = sum(1 for r in rows if (r.get("status") or r.get("result")) == "PASS")
ws_first = (REPO / "docs" / "WEBSTORM.md").read_text(encoding="utf-8").split("\n## ")[1]  # the newest run is the first section
webstorm = re.search(r"The (\d+) reports", ws_first).group(1)
ws_groups = [[c.strip() for c in row.strip().strip("|").split("|")] for row in ws_first.splitlines() if row.startswith("| ") and not row.startswith(("| Inspection", "| ---"))]
assert sum(int(g[1]) for g in ws_groups) == int(webstorm), "the groups in WEBSTORM.md must add up to its report count"


def span(label, start, end, text):
    a, b = cum[label]
    return (a + start, min(a + end, b), text)


captions = [
    span("a1", 0.0, 4.6, "Mask Parade: follow the lantern, then pick the mask. Made for a Cloud9 booth."),
    span("a1", 4.6, 10.0, "Six dances, 56 seconds. Identical masks swap places while you watch."),
    span("a1", 10.0, 15.0, "A booth game must teach itself in seconds, then hand over to the next guest."),
    span("a1", 15.0, 22.5, "Cloud9's own booth game, the AWS Aim Trainer, generated 83 leads. Source: Cloud9 case study."),
    span("a1", 22.5, 30.0, "Track the carry through the fight. The lantern shows who to follow."),
    span("a1", 30.0, 39.0, "Pick the masks. A fast right answer earns up to 50 bonus points a dance."),
    span("a2", 0.0, 6.2, "Dance six hides two lanterns among six masks. This guest finds both."),
    span("a2", 6.2, 10.6, "Top ten guests add initials. A guest who skips keeps the random name."),
    span("a2", 10.6, 14.0, "The playbill counts lanterns, speed bonus and answer time."),
    span("a3", 0.0, 4.0, "The second screen marquee updates by itself."),
    span("a4", 0.0, 5.0, "Scan this code and the same playbill opens on your phone."),
    span("a5", 0.0, 7.0, "Next guest. A second visitor starts at once, with nothing carried over."),
    span("a5", 7.0, 16.0, "Every dance has its own paths and cue. A run lasts 56 seconds."),
    span("a5", 16.0, 21.0, "This visitor picks a wrong mask, so this dance scores zero."),
    span("a6", 0.0, 6.0, "Ties are broken by total answer time, so speed matters."),
    span("a6", 6.0, 12.0, "Second playbill, second QR code, and a place on the board."),
    span("a7", 0.0, 5.4, "The marquee ranks both guests by points, then answer time."),
    span("a8", 0.0, 9.0, "Slow practice gives longer windows and never touches the board."),
    span("v-e2e", 0.0, 10.0, f"We tested the packaged build end to end: {ok} of {len(rows)} checks pass at 1280 by 720 and 1920 by 1080."),
    span("v-outside", 0.0, 6.0, "The QR encoder matches a public capacity table, 10 of 10."),
    span("v-task", 0.0, 5.5, "JetBrains Junie took its work from task files like this one."),
    span("v-log", 0.0, 5.0, f"Every Junie run is logged: {tasks} tasks and {reviews} reviews."),
    span("v-guidelines", 0.0, 4.0, "Junie's guidelines keep commits clean and tests first."),
    span("v-air", 0.0, 6.5, "JetBrains Air hunted for a fault our tests had missed. It found one, and fixed it."),
    span("v-webstorm", 0.0, 5.5, f"WebStorm checked the source: {webstorm} reports in {len(ws_groups)} groups, each group explained."),
    span("close", 0.0, 8.0, "Mask Parade. Open source and ready for the booth."),
]


def stamp(t):
    # whole milliseconds first, so a time like 56.9999999 prints as 00:00:57,000 and not 00:00:56,999
    h, rest = divmod(int(round(t * 1000)), 3600000)
    m, rest = divmod(rest, 60000)
    s, ms = divmod(rest, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def ass_time(t):
    h, rest = divmod(t, 3600)
    m, sec = divmod(rest, 60)
    return f"{int(h)}:{int(m):02d}:{sec:05.2f}"


(OUT / "film.srt").write_text("\n\n".join(f"{i}\n{stamp(a)} --> {stamp(b - 0.05)}\n{text}" for i, (a, b, text) in enumerate(captions, 1)) + "\n", encoding="utf-8")
head = ("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n\n[V4+ Styles]\n"
        "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n"
        "Style: Cap,Segoe UI,40,&H00FFFFFF,&H00FFFFFF,&H4A1C0A14,&H4A1C0A14,-1,0,0,0,100,100,0,0,3,14,0,2,60,60,26,1\n\n"
        "[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n")
(OUT / "film.ass").write_text(head + "".join(f"Dialogue: 0,{ass_time(a)},{ass_time(b - 0.05)},Cap,,0,0,0,,{t}\n" for a, b, t in captions), encoding="utf-8")
film = OUT / "mask-parade-silent-voice.mp4"
# The picture is 90 percent of the frame, over a dark, soft copy of itself. The captions stand in the free band below it, so they
# never lie over a button, a score or a mask.
# While the playbill page shows, its QR code stands beside it, large enough to scan from the film.
CODE = f"overlay=142:285:enable='between(t,{cum['a4'][0]:.3f},{cum['a4'][1] - 0.02:.3f})'"
LAYOUT = ("[0:v]split[front][back];[back]scale=480:270,boxblur=12:2,scale=1920:1080,eq=brightness=-0.22:saturation=0.85[soft];"
          "[front]scale=1728:972:flags=lanczos[small];[soft][small]overlay=96:10[page];" + f"[page][2:v]{CODE},ass=film.ass[out]")
os.chdir(OUT)
run("-i", "silent.mp4", "-i", "sound.wav", "-i", "code.png", "-filter_complex", LAYOUT, "-map", "[out]", "-map", "1:a", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", film.name)
print(json.dumps({"seconds": round(total, 2), "film": str(film), "captions": len(captions), "tasks": tasks, "reviews": reviews, "e2e": f"{ok}/{len(rows)}"}))
