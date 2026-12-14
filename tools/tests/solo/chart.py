"""Generate an original offline input test with a 90-second click track."""
from io import BytesIO
from math import pi, sin
from struct import pack
from sys import argv
from wave import open as wave_open
from zipfile import ZipFile, ZIP_DEFLATED

# Two inputs per second, all close enough to the centre to play without
# aiming. Each event still passes through input processing and judgement.
chart = """osu file format v14

[General]
AudioFilename: clicks.wav
Mode: 0
StackLeniency: 0

[Metadata]
Title:Solo timing test
Artist:Local
Creator:Local
Version:Steady

[Difficulty]
HPDrainRate:0
CircleSize:3
OverallDifficulty:3
ApproachRate:6
SliderMultiplier:1.4
SliderTickRate:1

[TimingPoints]
0,500,4,1,1,40,1,0

[HitObjects]
"""
for i in range(168):
    chart += f"{244 if i % 2 else 268},192,{3000 + 500 * i},{5 if i % 4 == 0 else 1},0,0:0:0:0:\n"

audio = BytesIO()
with wave_open(audio, 'wb') as sound:
    sound.setparams((1, 2, 22050, 0, 'NONE', ''))
    tick = b''.join(pack('<h', int(1800 * sin(2 * pi * 440 * i / 22050) * (1 - i / 441))) for i in range(441))
    sound.writeframes((tick + bytes(22050 - len(tick))) * 180)
with ZipFile(argv[1], 'w', compression=ZIP_DEFLATED) as out:
    out.writestr('clicks.wav', audio.getvalue())
    out.writestr('steady.osu', chart)
