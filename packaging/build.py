#!/usr/bin/env python3
"""Build a self-contained Slopsmith desktop bundle for the current platform.

Produces the portable layout that lib/audio.py's `_bundled_bin_dir()` already
knows how to detect:

    Slopsmith-<version>-<platform>/
      Slopsmith[.exe]        native launcher (packaging/launcher, Go)
      LICENSE.txt            Slopsmith's AGPL-3.0 license
      README.txt             end-user quick start
      resources/
        python/              portable CPython (python-build-standalone)
        slopsmith/           the application (server.py, lib/, static/, plugins/)
        bin/                 vgmstream-cli, ffmpeg, ffprobe (+ their licenses)

The bundle runs from any directory — the launcher wires HOST/PORT/CONFIG_DIR/
PYTHONPATH and starts `resources/python/... main.py`.

Third-party artifacts are downloaded at build time:
  - CPython:   astral-sh/python-build-standalone (install_only, includes pip —
               required so runtime plugin `pip install` keeps working).
               Verified against the release's published .sha256 asset.
  - ffmpeg:    BtbN/FFmpeg-Builds `latest` master GPL build (dated autobuild
               tags are pruned upstream after ~10 days, so `latest` is the only
               URL that stays valid). Verified against the release's
               checksums.sha256 when available.
  - vgmstream: Windows: official win64 release zip for VGMSTREAM_TAG.
               Linux: built from source at VGMSTREAM_TAG (commit-pinned),
               same CMake flags as the Dockerfile.

Offline / air-gapped builds can bypass every download with --python-dir,
--ffmpeg, --ffprobe and --vgmstream.

Environment overrides:
  GITHUB_TOKEN / GH_TOKEN   authenticated GitHub API calls (avoids rate limits)
  PBS_TAG                   pin a python-build-standalone release tag
  PYTHON_SERIES             CPython minor series to bundle (default 3.12)
  FFMPEG_URL                full URL to an ffmpeg archive (overrides BtbN latest)
  FFMPEG_SHA256             expected sha256 for the ffmpeg archive
  VGMSTREAM_TAG             vgmstream release tag (default r2083)
  VGMSTREAM_COMMIT          expected commit for VGMSTREAM_TAG (Linux source build)
  VGMSTREAM_WIN64_SHA256    expected sha256 for the Windows vgmstream zip
"""

import argparse
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]

PYTHON_SERIES = os.environ.get("PYTHON_SERIES", "3.12")
VGMSTREAM_TAG = os.environ.get("VGMSTREAM_TAG", "r2083")
# Tags are movable refs upstream; pin the commit the tag must resolve to
# (same guard as build-proxmox-ct.sh) so a re-tag is caught at build time.
VGMSTREAM_COMMIT = os.environ.get(
    "VGMSTREAM_COMMIT", "57df2e179d929532094f4e4dd42ce5395514622b"
)
VGMSTREAM_REPO = "https://github.com/vgmstream/vgmstream.git"

# Files/dirs copied into resources/slopsmith. Everything the server needs at
# runtime and nothing else (no tests, no docs, no CI config).
APP_FILES = ["server.py", "main.py", "VERSION", "tailwind.config.js",
             "requirements.txt", "LICENSE"]
APP_DIRS = ["lib", "static", "plugins"]
COPY_IGNORE = shutil.ignore_patterns(
    "__pycache__", "*.pyc", ".git", ".gitignore", "node_modules",
    ".pytest_cache", "note_detect_recordings",
)


def log(msg: str) -> None:
    print(f"[build] {msg}", flush=True)


def die(msg: str) -> "NoReturn":  # noqa: F821
    print(f"[build] ERROR: {msg}", file=sys.stderr, flush=True)
    sys.exit(1)


# ── download helpers ─────────────────────────────────────────────────────────

def _urlopen(url: str, accept: str | None = None):
    req = urllib.request.Request(url)
    req.add_header("User-Agent", "slopsmith-release-build")
    if accept:
        req.add_header("Accept", accept)
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        req.add_header("Authorization", f"Bearer {token}")
    return urllib.request.urlopen(req, timeout=120)


def github_api(url: str) -> dict:
    with _urlopen(url, accept="application/vnd.github+json") as resp:
        return json.load(resp)


def download(url: str, dest: Path) -> Path:
    log(f"downloading {url}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with _urlopen(url) as resp, open(dest, "wb") as out:
        shutil.copyfileobj(resp, out, length=1 << 20)
    log(f"  -> {dest.name} ({dest.stat().st_size / (1 << 20):.1f} MiB)")
    return dest


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_sha256(path: Path, expected: str, what: str) -> None:
    actual = sha256_file(path)
    if actual != expected.lower().strip():
        die(f"sha256 mismatch for {what}:\n  expected {expected}\n  actual   {actual}")
    log(f"  sha256 verified for {what}")


def extract_archive(archive: Path, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    if archive.name.endswith(".zip"):
        with zipfile.ZipFile(archive) as zf:
            zf.extractall(dest)
    else:
        with tarfile.open(archive) as tf:
            try:
                tf.extractall(dest, filter="tar")  # py>=3.12 (keeps symlinks, blocks escapes)
            except TypeError:
                tf.extractall(dest)
    # zipfile drops the executable bit; restore it where it matters later.


def find_one(root: Path, names: list[str]) -> Path | None:
    for name in names:
        hits = sorted(root.rglob(name))
        if hits:
            return hits[0]
    return None


# ── component fetchers ───────────────────────────────────────────────────────

def fetch_python(dest: Path, plat: str, work: Path) -> None:
    """Download python-build-standalone install_only build into dest."""
    triple = {
        "linux-x64": "x86_64-unknown-linux-gnu",
        "windows-x64": "x86_64-pc-windows-msvc",
    }[plat]
    tag = os.environ.get("PBS_TAG", "").strip()
    api = "https://api.github.com/repos/astral-sh/python-build-standalone/releases/"
    api += f"tags/{tag}" if tag else "latest"
    release = github_api(api)
    pattern = re.compile(
        rf"^cpython-{re.escape(PYTHON_SERIES)}\.\d+\+\d+-{re.escape(triple)}-install_only\.tar\.gz$"
    )
    assets = {a["name"]: a for a in release.get("assets", [])}
    match = next((a for n, a in sorted(assets.items()) if pattern.match(n)), None)
    if not match:
        die(f"no python-build-standalone asset matching {pattern.pattern} "
            f"in release {release.get('tag_name')}")
    tarball = download(match["browser_download_url"], work / match["name"])
    sha_asset = assets.get(match["name"] + ".sha256")
    if sha_asset:
        with _urlopen(sha_asset["browser_download_url"]) as resp:
            expected = resp.read().decode().split()[0]
        verify_sha256(tarball, expected, match["name"])
    else:
        log(f"  WARNING: no .sha256 asset published for {match['name']}; skipping verification")
    extract_dir = work / "python-extract"
    extract_archive(tarball, extract_dir)
    src = extract_dir / "python"
    if not src.is_dir():
        die(f"unexpected python-build-standalone layout under {extract_dir}")
    shutil.copytree(src, dest, symlinks=True)
    log(f"bundled CPython from {release.get('tag_name')} ({match['name']})")


def fetch_ffmpeg(bin_dir: Path, plat: str, work: Path) -> None:
    """Download BtbN static ffmpeg + ffprobe into bin_dir."""
    default_asset = {
        "linux-x64": "ffmpeg-master-latest-linux64-gpl.tar.xz",
        "windows-x64": "ffmpeg-master-latest-win64-gpl.zip",
    }[plat]
    url = os.environ.get("FFMPEG_URL", "").strip() or (
        "https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/" + default_asset
    )
    archive = download(url, work / url.rsplit("/", 1)[-1])
    expected = os.environ.get("FFMPEG_SHA256", "").strip()
    if expected:
        verify_sha256(archive, expected, archive.name)
    elif "releases/latest/download" in url:
        # Verify against the checksums file published in the same release.
        # Integrity-only (same origin), but catches truncated downloads and
        # the rare race where `latest` rotates between the two fetches.
        try:
            with _urlopen(
                "https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/checksums.sha256"
            ) as resp:
                sums = resp.read().decode()
            line = next((l for l in sums.splitlines() if l.strip().endswith(archive.name)), None)
            if line:
                verify_sha256(archive, line.split()[0], archive.name)
            else:
                log(f"  WARNING: {archive.name} not in checksums.sha256; skipping verification")
        except Exception as exc:  # noqa: BLE001 - verification is best-effort here
            log(f"  WARNING: could not fetch BtbN checksums.sha256 ({exc}); skipping verification")
    extract_dir = work / "ffmpeg-extract"
    extract_archive(archive, extract_dir)
    exe = ".exe" if plat.startswith("windows") else ""
    for tool in ("ffmpeg", "ffprobe"):
        src = find_one(extract_dir, [tool + exe])
        if not src:
            die(f"{tool}{exe} not found inside {archive.name}")
        dst = bin_dir / (tool + exe)
        shutil.copy2(src, dst)
        dst.chmod(0o755)
    lic = find_one(extract_dir, ["LICENSE.txt"])
    if lic:
        shutil.copy2(lic, bin_dir / "FFMPEG-LICENSE.txt")
    log("bundled ffmpeg + ffprobe (BtbN GPL static build)")


def fetch_vgmstream_windows(bin_dir: Path, work: Path) -> None:
    """Download the official vgmstream win64 CLI zip (exe + codec DLLs)."""
    base = f"https://github.com/vgmstream/vgmstream/releases/download/{VGMSTREAM_TAG}/"
    last_error = None
    archive = None
    for candidate in ("vgmstream-win64.zip", "vgmstream-win.zip"):
        try:
            archive = download(base + candidate, work / candidate)
            break
        except Exception as exc:  # noqa: BLE001
            last_error = exc
    if archive is None:
        die(f"could not download vgmstream {VGMSTREAM_TAG} Windows zip: {last_error}")
    expected = os.environ.get("VGMSTREAM_WIN64_SHA256", "").strip()
    if expected:
        verify_sha256(archive, expected, archive.name)
    extract_dir = work / "vgmstream-extract"
    extract_archive(archive, extract_dir)
    cli = find_one(extract_dir, ["vgmstream-cli.exe"])
    if not cli:
        die(f"vgmstream-cli.exe not found inside {archive.name}")
    # The exe needs its sibling DLLs — copy everything from its directory.
    for item in cli.parent.iterdir():
        if item.is_file():
            shutil.copy2(item, bin_dir / item.name)
    log(f"bundled vgmstream-cli.exe ({VGMSTREAM_TAG}) + codec DLLs")


def build_vgmstream_linux(bin_dir: Path, work: Path) -> None:
    """Build vgmstream-cli from source, same flags as the Dockerfile."""
    for tool in ("git", "cmake", "make"):
        if not shutil.which(tool):
            die(f"'{tool}' is required to build vgmstream from source "
                f"(or pass --vgmstream /path/to/vgmstream-cli)")
    src = work / "vgmstream-src"
    subprocess.run(
        ["git", "clone", "--depth", "1", "--branch", VGMSTREAM_TAG,
         VGMSTREAM_REPO, str(src)],
        check=True,
    )
    head = subprocess.run(
        ["git", "-C", str(src), "rev-parse", "HEAD"],
        check=True, capture_output=True, text=True,
    ).stdout.strip()
    if VGMSTREAM_COMMIT and head != VGMSTREAM_COMMIT:
        die(f"vgmstream tag {VGMSTREAM_TAG} resolved to {head}, expected "
            f"{VGMSTREAM_COMMIT} — upstream re-tag? Verify before bumping "
            f"VGMSTREAM_COMMIT.")
    build = src / "build"
    subprocess.run(
        ["cmake", "-S", str(src), "-B", str(build),
         "-DCMAKE_BUILD_TYPE=Release",
         "-DBUILD_V123=OFF",
         "-DBUILD_AUDACIOUS=OFF",
         "-DBUILD_SHARED_LIBS=OFF",
         "-DUSE_FFMPEG=OFF"],
        check=True,
    )
    subprocess.run(
        ["cmake", "--build", str(build), "--config", "Release",
         "--target", "vgmstream_cli", f"-j{os.cpu_count() or 2}"],
        check=True,
    )
    built = find_one(build, ["vgmstream-cli"])
    if not built:
        die("vgmstream build finished but vgmstream-cli was not found")
    dst = bin_dir / "vgmstream-cli"
    shutil.copy2(built, dst)
    dst.chmod(0o755)
    log(f"built vgmstream-cli from source ({VGMSTREAM_TAG} @ {head[:12]})")


def build_launcher(out_path: Path, plat: str) -> None:
    if not shutil.which("go"):
        die("the Go toolchain is required to build the launcher "
            "(https://go.dev/dl/ — preinstalled on GitHub runners)")
    env = dict(os.environ, CGO_ENABLED="0")
    env["GOOS"] = "windows" if plat.startswith("windows") else "linux"
    env["GOARCH"] = "amd64"
    subprocess.run(
        ["go", "build", "-trimpath", "-ldflags", "-s -w",
         "-o", str(out_path), "."],
        cwd=REPO_ROOT / "packaging" / "launcher",
        env=env,
        check=True,
    )
    if not plat.startswith("windows"):
        out_path.chmod(0o755)
    log(f"built launcher -> {out_path.name}")


# ── assembly ─────────────────────────────────────────────────────────────────

def copy_app(app_dir: Path) -> None:
    app_dir.mkdir(parents=True)
    for name in APP_FILES:
        src = REPO_ROOT / name
        if src.is_file():
            shutil.copy2(src, app_dir / name)
    for name in APP_DIRS:
        shutil.copytree(REPO_ROOT / name, app_dir / name, ignore=COPY_IGNORE)
    log("copied application source into resources/slopsmith")


def pip_install(python_dir: Path, plat: str, app_dir: Path) -> None:
    if plat.startswith("windows"):
        py = python_dir / "python.exe"
    else:
        py = python_dir / "bin" / "python3"
    if not py.is_file():
        die(f"bundled python not found at {py}")
    if platform.system().lower().startswith("win") != plat.startswith("windows"):
        die(f"cannot run the bundled {plat} python on this host — "
            f"build each platform on its native runner")
    log("installing Python dependencies into the bundled runtime ...")
    subprocess.run(
        [str(py), "-m", "pip", "install",
         "--no-cache-dir", "--no-warn-script-location",
         "-r", str(app_dir / "requirements.txt")],
        check=True,
    )


def write_readme(root: Path, version: str, plat: str) -> None:
    exe = "Slopsmith.exe" if plat.startswith("windows") else "./slopsmith"
    (root / "README.txt").write_text(f"""Slopsmith {version} ({plat})
=======================================

Quick start
-----------
Run {exe} — it starts the Slopsmith server on this machine and opens
http://127.0.0.1:8000 in your browser. Keep the window open while playing;
close it (or Ctrl+C) to stop the server.

First run: open Settings in the web UI and point the DLC folder at your
songs directory (.psarc / .sloppak files).

Playing from other devices on your network (tablets, kids' machines):
start with HOST=0.0.0.0, then browse to http://<this-machine's-ip>:<port>.

Environment overrides
---------------------
  HOST         bind address        (default 127.0.0.1)
  PORT         port                (default 8000, or next free port)
  CONFIG_DIR   settings + caches   (default: %APPDATA%\\Slopsmith on Windows,
                                    ~/.local/share/slopsmith elsewhere)
  DLC_DIR      songs folder        (usually set via the Settings UI instead)
Launcher flags: -port N, -no-browser (also SLOPSMITH_NO_BROWSER=1).

Logs are written to CONFIG_DIR/logs/slopsmith.log.

Optional: install `fluidsynth` (and a General MIDI soundfont) to enable
audio synthesis for Guitar Pro imports that have no audio of their own.

Licensing
---------
Slopsmith is AGPL-3.0 (LICENSE.txt). The bundle includes:
  - CPython (PSF license), from astral-sh/python-build-standalone
  - ffmpeg/ffprobe (GPL static builds), from BtbN/FFmpeg-Builds —
    see resources/bin/FFMPEG-LICENSE.txt; sources at
    https://github.com/BtbN/FFmpeg-Builds
  - vgmstream-cli, from https://github.com/vgmstream/vgmstream ({VGMSTREAM_TAG})
""", encoding="utf-8")


def main() -> None:
    default_plat = "windows-x64" if platform.system().lower().startswith("win") else "linux-x64"
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--platform", choices=["linux-x64", "windows-x64"], default=default_plat)
    ap.add_argument("--output", default=str(REPO_ROOT / "dist"))
    ap.add_argument("--python-dir", help="use this portable CPython instead of downloading")
    ap.add_argument("--ffmpeg", help="use this ffmpeg binary instead of downloading")
    ap.add_argument("--ffprobe", help="use this ffprobe binary instead of downloading")
    ap.add_argument("--vgmstream", help="use this vgmstream-cli instead of downloading/building")
    ap.add_argument("--skip-pip", action="store_true",
                    help="skip installing requirements into the bundled python")
    args = ap.parse_args()

    plat = args.platform
    version = (REPO_ROOT / "VERSION").read_text().strip()
    out_root = Path(args.output).resolve()
    bundle = out_root / f"Slopsmith-{version}-{plat}"
    if bundle.exists():
        log(f"removing stale {bundle}")
        shutil.rmtree(bundle)
    resources = bundle / "resources"
    bin_dir = resources / "bin"
    bin_dir.mkdir(parents=True)

    log(f"building Slopsmith {version} for {plat} -> {bundle}")

    with tempfile.TemporaryDirectory(prefix="slopsmith-build-") as tmp:
        work = Path(tmp)

        copy_app(resources / "slopsmith")

        python_dir = resources / "python"
        if args.python_dir:
            shutil.copytree(Path(args.python_dir), python_dir, symlinks=True)
            log(f"copied portable python from {args.python_dir}")
        else:
            fetch_python(python_dir, plat, work)

        if not args.skip_pip:
            pip_install(python_dir, plat, resources / "slopsmith")

        exe = ".exe" if plat.startswith("windows") else ""
        if args.ffmpeg and args.ffprobe:
            for src, name in ((args.ffmpeg, "ffmpeg"), (args.ffprobe, "ffprobe")):
                dst = bin_dir / (name + exe)
                shutil.copy2(src, dst)
                dst.chmod(0o755)
            log("copied ffmpeg + ffprobe from local paths")
        else:
            fetch_ffmpeg(bin_dir, plat, work)

        if args.vgmstream:
            dst = bin_dir / ("vgmstream-cli" + exe)
            shutil.copy2(args.vgmstream, dst)
            dst.chmod(0o755)
            log("copied vgmstream-cli from local path")
        elif plat.startswith("windows"):
            fetch_vgmstream_windows(bin_dir, work)
        else:
            build_vgmstream_linux(bin_dir, work)

    launcher = bundle / ("Slopsmith.exe" if plat.startswith("windows") else "slopsmith")
    build_launcher(launcher, plat)

    shutil.copy2(REPO_ROOT / "LICENSE", bundle / "LICENSE.txt")
    write_readme(bundle, version, plat)

    log(f"done: {bundle}")
    # Machine-readable outputs for the CI workflow.
    print(f"::notice::bundle={bundle}")
    gh_out = os.environ.get("GITHUB_OUTPUT")
    if gh_out:
        with open(gh_out, "a", encoding="utf-8") as f:
            f.write(f"bundle_dir={bundle}\nversion={version}\n")


if __name__ == "__main__":
    main()
