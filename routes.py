"""Drum School backend — lesson pack installer + household profiles.

Endpoints (all under /api/plugins/drum_school):
  GET  /status            curriculum, install state, ffmpeg availability
  POST /install           (re)build the lesson pack into the DLC folder
  GET  /profiles          household profiles + per-lesson progress
  POST /profiles          {action: create|select|delete|record|reset_all, ...}

Lesson feedpaks are generated (synthesized audio + drum_tab charts, see
lessons.py) into DLC_DIR/tutorials-builtin/drum-school-v1/. The
`tutorials-builtin` path segment is the host's convention for exercise
content: the highway WS resolves it by path but the library scanner keeps
it out of the browse grid.

Host compatibility: written for feedBack (the platform formerly named
Slopsmith) and still runs on pre-rename installs — the song-directory
suffix is probed from the host's sloppak module (.feedpak when the host
knows FEEDPAK_EXT, legacy .sloppak otherwise), and everything else
(plugin context, /api/plugins/<id>/ routes, drum_tab manifest key) is
unchanged across the rename.

Profiles are a deliberately lightweight household model — the platform has
no authentication, so "accounts" here means named progress tracks stored
server-side (CONFIG_DIR/drum_school/progress.json) that any browser on the
LAN can switch between. Good for one family; not an auth boundary.
"""

from __future__ import annotations

import json
import shutil
import tempfile
import threading
import time
from pathlib import Path

MAX_PROFILES = 12
MAX_NAME_LEN = 24

_state: dict = {
    "log": None,
    "lessons": None,          # sibling module
    "config_dir": None,
    "get_dlc_dir": None,
    "progress_path": None,
    "lock": threading.Lock(),          # profiles file
    "install_lock": threading.Lock(),  # single concurrent build
    "install": {"state": "idle", "built": 0, "total": 0, "error": None},
    "suffix": ".feedpak",
}


def _song_suffix() -> str:
    """Pick the lesson-directory suffix the host understands. feedBack
    accepts both, but prefer the current branding when available."""
    try:
        import sloppak  # the host's lib/ is on sys.path
        if getattr(sloppak, "FEEDPAK_EXT", None):
            return ".feedpak"
    except Exception:
        pass
    return ".sloppak"


def _ffmpeg_cmd() -> str | None:
    """Prefer core's resolver (bundled-binary aware); fall back to PATH."""
    try:
        from audio import _ffmpeg_cmd as core_ffmpeg  # lib/ is on sys.path
        return core_ffmpeg()
    except Exception:
        return shutil.which("ffmpeg")


def _pack_dir() -> Path | None:
    dlc = _state["get_dlc_dir"]()
    if not dlc:
        return None
    return Path(dlc) / "tutorials-builtin" / _state["lessons"].PACK_DIRNAME


def _installed_pack() -> dict | None:
    pack_dir = _pack_dir()
    if pack_dir is None:
        return None
    marker = pack_dir / "pack.json"
    if not marker.is_file():
        return None
    try:
        pack = json.loads(marker.read_text(encoding="utf-8"))
    except Exception:
        return None
    if not isinstance(pack, dict) or not isinstance(pack.get("lessons"), list):
        return None
    for entry in pack["lessons"]:
        # Pre-0.2 packs recorded the song directory under "sloppak".
        if isinstance(entry, dict) and "file" not in entry and "sloppak" in entry:
            entry["file"] = entry["sloppak"]
    return pack


def _load_progress() -> dict:
    path = _state["progress_path"]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("profiles"), dict):
            return data
    except FileNotFoundError:
        pass
    except Exception as e:
        _state["log"].warning("progress.json unreadable, recreating: %s", e)
    return {"version": 1, "active": None, "profiles": {}}


def _save_progress(data: dict) -> None:
    path = _state["progress_path"]
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".progress-", dir=str(path.parent))
    try:
        with open(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        Path(tmp_name).replace(path)
    except BaseException:
        Path(tmp_name).unlink(missing_ok=True)
        raise


def _run_install() -> None:
    lessons = _state["lessons"]
    log = _state["log"]
    install = _state["install"]
    try:
        pack_dir = _pack_dir()
        if pack_dir is None:
            raise RuntimeError("DLC folder is not configured — set it in Settings first")
        ffmpeg = _ffmpeg_cmd()
        if not ffmpeg:
            raise RuntimeError("ffmpeg not found — required to encode lesson audio")

        def progress(i: int, total: int, title: str) -> None:
            install.update(built=i, total=total)
            log.info("drum_school: building lesson %d/%d (%s)", i + 1, total, title)

        install.update(state="building", built=0,
                       total=len(lessons.LESSONS), error=None)
        pack = lessons.build_pack(pack_dir, ffmpeg, progress=progress,
                                  suffix=_state["suffix"])
        install.update(state="ready", built=len(pack["lessons"]), error=None)
        log.info("drum_school: pack v%s ready (%d lessons) at %s",
                 pack["version"], len(pack["lessons"]), pack_dir)
    except Exception as e:
        log.exception("drum_school: lesson pack build failed")
        install.update(state="error", error=str(e))


def _start_install() -> bool:
    """Kick a background build. Returns False if one is already running."""
    if not _state["install_lock"].acquire(blocking=False):
        return False

    def worker():
        try:
            _run_install()
        finally:
            _state["install_lock"].release()

    threading.Thread(target=worker, name="drum-school-install", daemon=True).start()
    return True


def setup(app, context):
    log = context["log"]
    _state["log"] = log
    _state["lessons"] = context["load_sibling"]("lessons")
    _state["config_dir"] = Path(context["config_dir"])
    _state["get_dlc_dir"] = context["get_dlc_dir"]
    _state["progress_path"] = _state["config_dir"] / "drum_school" / "progress.json"
    _state["suffix"] = _song_suffix()

    lessons = _state["lessons"]
    log.info("drum_school: host song suffix %s", _state["suffix"])

    # Seed (or upgrade) the pack in the background at startup when the DLC
    # folder is already configured. First run on a fresh install waits for
    # the user to set a DLC folder; the screen offers an Install button.
    pack = _installed_pack()
    if _pack_dir() is not None and (pack is None or pack.get("version") != lessons.PACK_VERSION):
        log.info("drum_school: lesson pack missing or outdated — building in background")
        _start_install()
    elif pack is not None:
        _state["install"].update(state="ready", built=len(pack["lessons"]),
                                 total=len(pack["lessons"]))

    @app.get("/api/plugins/drum_school/status")
    def status():
        pack = _installed_pack()
        installed = (pack is not None
                     and pack.get("version") == lessons.PACK_VERSION)
        # When installed, serve the lesson list from pack.json — its `file`
        # entries carry the directory suffix the pack was actually built
        # with, which may differ from the current host probe (e.g. a pack
        # built pre-rename and reused after upgrading to feedBack).
        lesson_list = pack["lessons"] if installed else lessons.curriculum(_state["suffix"])
        return {
            "pack_version": lessons.PACK_VERSION,
            "installed": installed,
            "dlc_configured": _pack_dir() is not None,
            "ffmpeg": bool(_ffmpeg_cmd()),
            "install": dict(_state["install"]),
            "levels": lessons.LEVELS,
            "lessons": lesson_list,
            # Path prefix screens should join with each lesson's `file`
            # to build the playSong filename.
            "play_prefix": f"tutorials-builtin/{lessons.PACK_DIRNAME}/" if installed else None,
        }

    @app.post("/api/plugins/drum_school/install")
    def install():
        if _state["install"]["state"] == "building":
            return {"ok": True, "install": dict(_state["install"])}
        started = _start_install()
        return {"ok": started, "install": dict(_state["install"])}

    @app.get("/api/plugins/drum_school/profiles")
    def get_profiles():
        with _state["lock"]:
            return _load_progress()

    @app.post("/api/plugins/drum_school/profiles")
    async def post_profiles(request: dict):
        action = request.get("action") if isinstance(request, dict) else None
        with _state["lock"]:
            data = _load_progress()
            profiles = data["profiles"]

            if action == "create":
                name = str(request.get("name", "")).strip()[:MAX_NAME_LEN]
                if not name or any(ord(c) < 32 for c in name):
                    return {"ok": False, "error": "Give the profile a name."}
                if name in profiles:
                    return {"ok": False, "error": f"'{name}' already exists."}
                if len(profiles) >= MAX_PROFILES:
                    return {"ok": False, "error": "Profile limit reached."}
                profiles[name] = {"created": time.time(), "lessons": {}}
                data["active"] = name
            elif action == "select":
                name = str(request.get("name", ""))
                if name not in profiles:
                    return {"ok": False, "error": "No such profile."}
                data["active"] = name
            elif action == "delete":
                name = str(request.get("name", ""))
                profiles.pop(name, None)
                if data["active"] == name:
                    data["active"] = next(iter(profiles), None)
            elif action == "record":
                name = str(request.get("profile") or data.get("active") or "")
                if name not in profiles:
                    return {"ok": False, "error": "Pick a profile first."}
                lesson_id = str(request.get("lesson", ""))
                known = {l["id"] for l in _state["lessons"].curriculum()}
                if lesson_id not in known:
                    return {"ok": False, "error": "Unknown lesson."}
                try:
                    stars = max(0, min(3, int(request.get("stars", 0))))
                except (TypeError, ValueError):
                    stars = 0
                entry = profiles[name]["lessons"].setdefault(
                    lesson_id, {"stars": 0, "plays": 0})
                entry["plays"] = int(entry.get("plays", 0)) + 1
                entry["stars"] = max(int(entry.get("stars", 0)), stars)
                entry["last_played"] = time.time()
                accuracy = request.get("accuracy")
                if isinstance(accuracy, (int, float)) and 0 <= accuracy <= 100:
                    prev = entry.get("best_accuracy")
                    entry["best_accuracy"] = max(float(accuracy),
                                                 float(prev) if prev is not None else 0.0)
            elif action == "reset_all":
                data = {"version": 1, "active": None, "profiles": {}}
            else:
                return {"ok": False, "error": f"Unknown action {action!r}."}

            _save_progress(data)
            return {"ok": True, **data}

    log.info("drum_school ready (pack v%d, %d lessons)",
             lessons.PACK_VERSION, len(lessons.LESSONS))
