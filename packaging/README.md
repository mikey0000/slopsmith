# Desktop release packaging

Builds self-contained Slopsmith bundles for Windows and Linux — no Docker, no
system Python, no system ffmpeg required on the user's machine.

## Artifacts

Every `v*` tag (and any manual run of the **Release builds** workflow)
produces:

| Artifact | Platform | Notes |
|---|---|---|
| `Slopsmith-Setup-<ver>.exe` | Windows x64 | Inno Setup installer; Start-menu + optional desktop shortcut |
| `Slopsmith-<ver>-windows-x64.zip` | Windows x64 | Portable — unzip anywhere, run `Slopsmith.exe` |
| `slopsmith_<ver>_amd64.deb` | Debian/Ubuntu x64 | Installs to `/opt/slopsmith`, `slopsmith` on PATH, desktop entry |
| `Slopsmith-<ver>-linux-x64.tar.gz` | Linux x64 | Portable — untar anywhere, run `./slopsmith` |
| `SHA256SUMS.txt` | — | Checksums for all of the above |

To cut a release: bump `VERSION` (see the sync-version workflow), update
`CHANGELOG.md`, then push a tag like `v0.3.0`. The workflow builds both
platforms, smoke-tests each bundle by starting it and polling
`/api/version`, and publishes a GitHub Release with generated notes.

## Bundle layout

```
Slopsmith-<ver>-<platform>/
  Slopsmith[.exe]     Go launcher (packaging/launcher) — picks a port, sets
                      env defaults, starts the server, opens the browser
  LICENSE.txt         AGPL-3.0
  README.txt          end-user quick start
  resources/
    python/           portable CPython (python-build-standalone, incl. pip —
                      runtime plugin `pip install` keeps working)
    slopsmith/        server.py, main.py, lib/, static/, plugins/, VERSION
    bin/              vgmstream-cli, ffmpeg, ffprobe (+ FFMPEG-LICENSE.txt)
```

This is exactly the layout `lib/audio.py:_bundled_bin_dir()` detects
(`resources/slopsmith/lib/audio.py` → `resources/bin/`), so the bundled
binaries are preferred over anything on the user's PATH.

The launcher defaults (all overridable): `HOST=127.0.0.1`, `PORT=8000` (next
free port if taken), `CONFIG_DIR=%APPDATA%\Slopsmith` /
`~/.local/share/slopsmith`, `LOG_FILE=<config>/logs/slopsmith.log`. Flags:
`-port N`, `-no-browser`.

## Building locally

```bash
python3 packaging/build.py                 # current platform, downloads everything
python3 packaging/build.py --platform linux-x64 \
    --python-dir /path/to/portable-python \
    --ffmpeg /usr/local/bin/ffmpeg --ffprobe /usr/local/bin/ffprobe \
    --vgmstream /usr/local/bin/vgmstream-cli   # fully offline
```

Requirements: Python 3.10+, Go toolchain; on Linux (when not passing
`--vgmstream`) also `cmake`, `yasm`, `pkg-config` and the dev packages for
mpg123/vorbis/speex/opus.

Then:

```bash
bash packaging/linux/build_deb.sh dist/Slopsmith-<ver>-linux-x64 <ver> dist
```

Windows installer (on a machine with Inno Setup 6):

```powershell
ISCC.exe /DAppVersion=<ver> /DBundleDir=<abs bundle path> /DOutputDir=dist packaging\windows\installer.iss
```

## Third-party components & pins

| Component | Source | Pin / verification |
|---|---|---|
| CPython | astral-sh/python-build-standalone | latest release (pin with `PBS_TAG`); sha256 verified against the published `.sha256` asset |
| ffmpeg/ffprobe | BtbN/FFmpeg-Builds (`master-latest` GPL static) | dated autobuilds are pruned upstream, so `latest` is used; verified against the release's `checksums.sha256`; override with `FFMPEG_URL` (+`FFMPEG_SHA256`) |
| vgmstream (Linux) | built from source | tag `r2083`, commit-pinned (`VGMSTREAM_COMMIT`), same CMake flags as the Dockerfile |
| vgmstream (Windows) | official release zip for `r2083` | optional `VGMSTREAM_WIN64_SHA256` |

GPL note: the ffmpeg build is GPL — its license ships in
`resources/bin/FFMPEG-LICENSE.txt` and the bundle README points at
BtbN/FFmpeg-Builds for corresponding sources (same approach as the
Dockerfile).

`fluidsynth` is **not** bundled (needed only to synthesize audio for Guitar
Pro imports without audio). The deb `Recommends:` it; the bundle README tells
Windows users how to get it. `lib/gp2midi.py` already degrades with an
actionable install hint.

## Known limitations

- x64 only for now. Linux arm64 / macOS need a matching runner plus arm64
  artifact selection in `build.py` (the structure is already
  parameterized by platform triple).
- The Windows binaries are unsigned — expect a SmartScreen "unknown
  publisher" prompt.
