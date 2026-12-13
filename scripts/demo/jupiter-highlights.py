"""Render the 779-frame Jupiter finale from the December 11 FINAL capture."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess as sp
from tempfile import TemporaryDirectory

SONG = Path(__file__).resolve().parents[2] / "public/audio/assemble-song.mp3"

# seconds in the raw JUP ride, exact output frame counts at 30 fps
SHOTS = [
    (3.9, 5.2, 45, 'CoinGecko API', 'Find the deepest pools', '#a5e05a'),
    (5.5, 6.92, 32, 'Solana devnet', 'Open the budget', '#ffcc65'),
    (10.88, 11.69, 40, 'CoinGecko API', 'Check top holders', '#a5e05a'),
    (24.01, 26.01, 38, 'Market', 'Price and volume', '#ff79a7'),
    (26.01, 28.05, 38, 'Liquidity', 'Pool depth and activity', '#42dfcf'),
    (28.05, 30.88, 38, 'Safety', 'Mint and freeze controls', '#98c6ff'),
    (30.88, 33.02, 55, 'Composer', 'Summarise checked findings', '#c2a3ff'),
    (33.02, 34.04, 24, 'Solana devnet', 'Return unused funds', '#ffcc65'),
    (34.04, 35.9, 50, 'A2UI  /  Your browser', 'Render the checked brief', '#4af1bd'),
]


def check_capture(path, digest):
    # These are edit decisions for one specific recording, never arbitrary runs.
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise SystemExit(f"Unexpected capture for this edit: {path}")


def render(folder, tmp):
    raw = folder / "clips/s11-assemble.webm"
    cut = folder / "reddi-redd-demo-roughcut-final.mp4"
    voice = folder / "voice/s11-assemble.wav"
    check_capture(raw, "0375f64844e5ef00294b0f099659035ba3e0d8d224eb7950a772cd843cb8dae6")
    check_capture(cut, "d036a7d9f3fa85d286d7cf78b818dcfc9b392a38469d161eb5f9a1055fb54951")

    def ffmpeg(*args):
        sp.run(["ffmpeg", "-nostdin", "-loglevel", "error", *args], cwd=tmp, check=True)

    # Keep the actual answer cards next to the browser hop, clear of the flash.
    ffmpeg("-ss", "83", "-i", cut, "-vf", "crop=1260:490:90:140,scale=540:-1",
           "-frames:v", "1", "panels.png")
    inputs = ["-i", raw]
    parts = []
    for i, (start, end, frames, name, detail, color) in enumerate(SHOTS):
        tag = f"tag{i}.png"
        svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="570" height="159">
         <rect x="6" y="6" width="554" height="145" rx="18" fill="#080e20" fill-opacity=".98" stroke="#36435d"/>
         <rect x="7" y="27" width="5" height="98" rx="2" fill="{color}"/>
         <g font-family="Helvetica Neue,Arial,sans-serif">
         <text x="33" y="39" fill="{color}" font-size="17" font-weight="bold" letter-spacing="2.5">JUP   /   REPLAY HIGHLIGHTS     {i+1:02d}</text>
         <text x="32" y="87" font-size="37" font-weight="bold" fill="#fff">{name}</text>
         <text x="33" y="126" font-size="26" fill="#d2dff8">{detail}</text></g></svg>"""
        sp.run(["rsvg-convert", "-o", tag], input=svg.encode(), cwd=tmp, check=True)
        inputs.extend(["-i", tag])
        speed = frames / 30 / (end - start)
        parts.append(
            f"[0:v]trim=start={start}:end={end},setpts=(PTS-STARTPTS)*{speed},fps=30,"
            f"tpad=stop_mode=clone:stop=10,trim=end_frame={frames},setpts=N/(30*TB)[c{i}];"
            f"[c{i}][{i+1}:v]overlay=0:0[o{i}]"
        )
    labels = "".join(f"[o{i}]" for i in range(len(SHOTS)))
    parts.append(f"{labels}concat=n={len(SHOTS)}:v=1:a=0,fps=30[v]")
    encode = ["-c:v", "libx264", "-crf", "15", "-preset", "veryfast"]
    ffmpeg(*inputs, "-filter_complex", ";".join(parts), "-map", "[v]", *encode, "ride.mp4")

    # Cue the hook at 121.3 s in the song, 12 s into the edit. Never retime the audio.
    mix = (
        "[0:a]aresample=48000,afade=t=in:d=0.6,afade=t=out:st=23.5:d=2.46,"
        "volume='0.6*(1-0.68*clip((t-18.6)/0.6,0,1))':eval=frame[m];"
        "[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=19300:all=1[vo];"
        "[m][vo]amix=inputs=2:normalize=0:duration=first[a]"
    )
    ffmpeg("-ss", "109.3", "-t", "25.966667", "-i", SONG, "-i", voice,
           "-filter_complex", mix, "-map", "[a]", "finale.wav")
    video = (
        "[0:v][2:v]overlay=10:165:enable='between(n,310,351)'[ride];"
        "[1:v]trim=start_frame=4798:end_frame=5217,setpts=N/(30*TB)[robot];"
        "[ride][robot]concat=n=2:v=1:a=0,fps=30[v]"
    )
    ffmpeg("-i", "ride.mp4", "-i", cut, "-i", "panels.png", "-i", "finale.wav",
           "-filter_complex", video, "-map", "[v]", "-map", "3:a", *encode,
           "-c:a", "aac", "-b:a", "224k", "-movflags", "+faststart", "finale.mp4")
    path = tmp / "finale.mp4"
    streams = json.loads(sp.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", path
    ]))["streams"]
    if len(streams) != 2 or streams[0]["nb_frames"] != "779" or abs(float(streams[1]["duration"]) - 779/30) > .04:
        raise SystemExit("Expected 779 frames and matching audio")
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new output file")
    with TemporaryDirectory() as tmp:
        result = render(args.capture.resolve(), Path(tmp))
        with args.output.open("xb") as out:
            out.write(result.read_bytes())
