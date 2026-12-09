"""worker/reader.py: ffmpeg's stderr must not block the frames on stdout."""
import subprocess
import sys

import reader  # noqa: E402  (worker/reader.py)

# what ffmpeg does on a damaged stretch of a DVR file: one error line per
# frame on stderr (far beyond the pipe buffer) before the rest of the frames
NOISY = ("import sys\n"
         "for i in range(20000): sys.stderr.write(f'[h264] error while decoding MB {i}\\n')\n"
         "sys.stderr.flush()\n"
         "sys.stdout.write('frames'); sys.stdout.flush()\n")


def test_stderr_full_of_errors_does_not_block_stdout():
    proc = subprocess.Popen([sys.executable, "-c", NOISY], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    tail = reader.StderrTail(proc.stderr, lines=3)
    try:
        assert proc.wait(timeout=30) == 0  # without draining, it hangs on stderr (TimeoutExpired)
        assert proc.stdout.read() == b"frames"
    finally:
        proc.kill()
    assert tail.text().splitlines() == [f"[h264] error while decoding MB {i}" for i in (19997, 19998, 19999)]


def test_rotated_video_is_read_upright(tmp_path):
    """A phone held upright: 320×240 stored with "rotate 90" → every reader gives 240×320."""
    import subprocess

    import numpy as np

    import reader

    flat, video = tmp_path / "flat.mp4", tmp_path / "upright.mp4"
    ff = reader._ffmpeg()
    # left half red, right half blue; rotated 90° clockwise the red half is on top
    subprocess.run([ff, "-loglevel", "error", "-f", "lavfi", "-i", "color=red:s=160x240:r=10:d=1", "-f", "lavfi", "-i",
                    "color=blue:s=160x240:r=10:d=1", "-filter_complex", "hstack", "-pix_fmt", "yuv420p", str(flat)], check=True)
    subprocess.run([ff, "-loglevel", "error", "-display_rotation", "-90", "-i", str(flat), "-c", "copy", str(video)], check=True)

    info = reader.video_info(str(video))
    assert (info["width"], info["height"], info["rotation"]) == (240, 320, 90)
    r = reader.VideoReader(str(video))
    frame = r.read()
    r.close()
    assert not r.gpu and frame.shape[:2] == (320, 240)
    top, bottom = frame[:140].reshape(-1, 3).mean(0), frame[180:].reshape(-1, 3).mean(0)  # BGR
    assert top[2] > 150 > top[0] and bottom[0] > 150 > bottom[2]
    cap, rotation = reader.open_capture(str(video))
    ok, stored = cap.read()
    cap.release()
    assert ok and reader.upright(stored, rotation).shape[:2] == (320, 240)
    assert np.abs(reader.upright(stored, rotation).astype(int) - frame.astype(int)).mean() < 12
