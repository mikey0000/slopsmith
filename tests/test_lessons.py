"""Standalone tests for the Drum School lesson builder.

Runs without a feedBack host: ffmpeg is stubbed with a script that copies
its input to the output path, so no audio tooling is required.
"""

import json
import os
import stat
import sys
from pathlib import Path

import pytest
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import drumsynth  # noqa: E402
import lessons  # noqa: E402
import routes  # noqa: E402


@pytest.fixture()
def stub_ffmpeg(tmp_path):
    """An 'ffmpeg' that copies the -i input to the final positional arg."""
    script = tmp_path / "ffmpeg"
    script.write_text(
        '#!/bin/sh\n'
        'in=""; prev=""\n'
        'for a in "$@"; do\n'
        '  if [ "$prev" = "-i" ]; then in="$a"; fi\n'
        '  prev="$a"; out="$a"\n'
        'done\n'
        'cp "$in" "$out"\n'
    )
    script.chmod(script.stat().st_mode | stat.S_IEXEC)
    return str(script)


def test_curriculum_shape():
    cur = lessons.curriculum()
    assert len(cur) == 12
    assert len({l["id"] for l in cur}) == 12
    assert sorted({l["level"] for l in cur}) == [1, 2, 3, 4, 5]
    for meta in cur:
        # Short, kid-sized tracks: 1-2 minutes with a little slack.
        assert 55 <= meta["duration"] <= 130, meta["id"]
        assert meta["file"] == f"{meta['id']}.feedpak"
        assert meta["sections"][0] == "Count-in"
        assert meta["skills"] and meta["blurb"]


def test_curriculum_legacy_suffix():
    cur = lessons.curriculum(suffix=".sloppak")
    assert all(l["file"].endswith(".sloppak") for l in cur)


def test_every_lesson_expands_cleanly():
    for lesson in lessons.LESSONS:
        expanded = lessons._expand_lesson(lesson)
        hits = expanded["hits"]
        assert hits == sorted(hits, key=lambda h: h["t"])
        assert all(1 <= h["v"] <= 127 for h in hits)
        assert hits[-1]["t"] < expanded["duration"]
        # Section markers monotonic and within the song.
        times = [s["time"] for s in expanded["sections"]]
        assert times == sorted(times)
        assert times[-1] < expanded["duration"]


def test_oneshots_render_for_every_used_piece():
    used = set()
    for lesson in lessons.LESSONS:
        used |= {h["p"] for h in lessons._expand_lesson(lesson)["hits"]}
    for piece in used:
        shot = drumsynth.oneshot(piece)
        assert shot and max(abs(v) for v in shot) > 0.05, piece
        assert piece in lessons._FALLBACK_LANE, piece
        assert piece in lessons._KIT_NAMES, piece


def test_build_lesson_writes_valid_feedpak(tmp_path, stub_ffmpeg):
    lesson = lessons.LESSONS[0]
    out = tmp_path / f"{lesson['id']}.feedpak"
    meta = lessons.build_lesson(lesson, out, stub_ffmpeg)
    assert meta["file"] == out.name

    manifest = yaml.safe_load((out / "manifest.yaml").read_text())
    for key in ("title", "artist", "duration", "arrangements", "stems", "drum_tab"):
        assert key in manifest, key
    assert manifest["drum_school"]["pack_version"] == lessons.PACK_VERSION

    tab = json.loads((out / "drum_tab.json").read_text())
    assert tab["version"] == 1
    assert isinstance(tab["hits"], list) and tab["hits"]
    assert {k["id"] for k in tab["kit"]} == {h["p"] for h in tab["hits"]}

    arr = json.loads((out / "arrangements" / "drums.json").read_text())
    assert len(arr["notes"]) == len(tab["hits"])
    assert all(0 <= n["s"] <= 5 for n in arr["notes"])
    assert (out / "stems" / "full.ogg").stat().st_size > 100_000
    assert not (out / "stems" / "full.wav").exists()


def test_build_pack_marker_and_suffix(tmp_path, stub_ffmpeg):
    # Build a single-lesson pack (monkeypatched) to keep the test fast.
    original = lessons.LESSONS
    lessons.LESSONS = original[:1]
    try:
        pack = lessons.build_pack(tmp_path, stub_ffmpeg, suffix=".sloppak")
    finally:
        lessons.LESSONS = original
    assert pack["version"] == lessons.PACK_VERSION
    assert pack["suffix"] == ".sloppak"
    assert (tmp_path / pack["lessons"][0]["file"]).is_dir()
    on_disk = json.loads((tmp_path / "pack.json").read_text())
    assert on_disk == pack


def test_song_suffix_probe(monkeypatch, tmp_path):
    # No host sloppak module importable -> legacy suffix.
    monkeypatch.setattr(sys, "path", [str(tmp_path)] + sys.path)
    assert routes._song_suffix() == ".sloppak"

    # Fake a feedBack host module exposing FEEDPAK_EXT.
    (tmp_path / "sloppak.py").write_text('FEEDPAK_EXT = ".feedpak"\n')
    sys.modules.pop("sloppak", None)
    try:
        assert routes._song_suffix() == ".feedpak"
    finally:
        sys.modules.pop("sloppak", None)


def test_legacy_pack_json_field_normalised(tmp_path, monkeypatch):
    pack_dir = tmp_path / "tutorials-builtin" / lessons.PACK_DIRNAME
    pack_dir.mkdir(parents=True)
    (pack_dir / "pack.json").write_text(json.dumps({
        "version": lessons.PACK_VERSION,
        "lessons": [{"id": "01-keeping-time", "sloppak": "01-keeping-time.sloppak"}],
    }))
    monkeypatch.setitem(routes._state, "get_dlc_dir", lambda: tmp_path)
    monkeypatch.setitem(routes._state, "lessons", lessons)
    pack = routes._installed_pack()
    assert pack["lessons"][0]["file"] == "01-keeping-time.sloppak"
