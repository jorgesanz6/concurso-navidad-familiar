import os
import subprocess
import sys
import tempfile

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOUNDS_DIR = os.path.join(ROOT_DIR, 'data', 'sonidos')
os.makedirs(SOUNDS_DIR, exist_ok=True)

SOUNDS = [
    ('ruleta', 'https://www.youtube.com/watch?v=C9ihf9YBYhU', 3.2),
    ('categoria', 'https://www.youtube.com/watch?v=pjoomzicIhw', 2.5),
    ('pulsador', 'https://www.youtube.com/watch?v=Yne1eOEVNI4', 1.8),
    ('tension', 'https://www.youtube.com/watch?v=edIncAZ17XY', 5.2),
    ('acierto', 'https://www.youtube.com/watch?v=LLuH9kFe2MM', 3.5),
    ('fallo', 'https://www.youtube.com/watch?v=7teTvq2MHH0', 2.5),
    ('rebote', 'https://www.youtube.com/watch?v=xcY6fZOXkK8', 2.5),
    ('tiempo_agotado', 'https://www.youtube.com/watch?v=PEqSvldPSbI', 2.5),
    ('victoria', 'https://www.youtube.com/watch?v=zFp_lMHfba8', 6.5),
    ('descanso', 'https://www.youtube.com/watch?v=oPV4hTdpuB4', 15.0),
]

def main():
    failed = []
    with tempfile.TemporaryDirectory() as tmpdir:
        for key, url, max_dur in SOUNDS:
            raw_tpl = os.path.join(tmpdir, f'{key}.%(ext)s')
            out_mp3 = os.path.join(SOUNDS_DIR, f'{key}.mp3')
            try:
                subprocess.run(
                    [
                        sys.executable, '-m', 'yt_dlp',
                        '-f', 'bestaudio/best',
                        '--no-playlist',
                        '--quiet', '--no-warnings',
                        '-o', raw_tpl,
                        url,
                    ],
                    check=True,
                    timeout=60,
                )
                downloaded = [
                    os.path.join(tmpdir, f)
                    for f in os.listdir(tmpdir)
                    if f.startswith(f'{key}.')
                ]
                if not downloaded:
                    raise RuntimeError('No file downloaded')
                raw_file = downloaded[0]

                # Trim leading silence (-45dB), cap duration, normalize loudness
                af_filter = (
                    'silenceremove=start_periods=1:start_duration=0.05:'
                    'start_threshold=-45dB,loudnorm'
                )
                subprocess.run(
                    [
                        'ffmpeg', '-y', '-loglevel', 'error',
                        '-i', raw_file,
                        '-t', str(max_dur),
                        '-af', af_filter,
                        '-c:a', 'libmp3lame', '-b:a', '192k',
                        out_mp3,
                    ],
                    check=True,
                    timeout=45,
                )
                size = os.path.getsize(out_mp3)
                if size < 2000:
                    raise RuntimeError(f'Output too small: {size} bytes')
                print(f'OK: {key}.mp3 ({size} bytes)')
            except Exception as exc:
                print(f'FAIL: {key} -> {exc}')
                failed.append(key)

    if failed:
        print('Failed sounds:', failed)
        sys.exit(1)
    print(f'All {len(SOUNDS)} sounds processed successfully!')

if __name__ == '__main__':
    main()
