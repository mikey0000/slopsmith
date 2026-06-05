"""Unit tests for the pure helpers in lib/retune.py.

The subprocess/RsCli-backed paths (_ensure_arrangement_xmls,
_recompile_sngs_from_xml, retune_to_standard) are filesystem/binary heavy and
exempt from unit coverage; these tests cover the side-effect-free helpers.
"""

from pathlib import Path

import pytest

import retune


@pytest.mark.parametrize(
    "name,expected",
    [
        ("song_lead.sng", True),
        ("song_rhythm.sng", True),
        ("song_bass.sng", True),
        ("song_combo.sng", True),
        ("song_vocals.sng", False),
        ("song_jvocals.sng", False),
        ("song_showlights.sng", False),
        ("SONG_VOCALS.sng", False),  # case-insensitive
        ("vocals.sng", False),  # unprefixed token
        ("showlights.sng", False),
        ("vocalsong_lead.sng", True),  # key contains "vocals" but is instrumental
        ("showlightsband_rhythm.sng", True),
    ],
)
def test_is_instrumental_sng(name, expected):
    assert retune._is_instrumental_sng(Path(name)) is expected


def test_sng_platform_detects_mac():
    paths = [Path("songs/bin/macos/song_lead.sng")]
    assert retune._sng_platform(paths) == "mac"


def test_sng_platform_defaults_to_pc():
    paths = [Path("songs/bin/generic/song_lead.sng")]
    assert retune._sng_platform(paths) == "pc"


def test_sng_platform_mac_wins_when_mixed():
    paths = [
        Path("songs/bin/generic/song_lead.sng"),
        Path("songs/bin/macos/song_lead.sng"),
    ]
    assert retune._sng_platform(paths) == "mac"


def test_rscli_candidates_dedupes_preserving_order(monkeypatch):
    # RSCLI_PATH and the module-level RSCLI resolve to the same path -> one entry.
    monkeypatch.setenv("RSCLI_PATH", str(retune.RSCLI))
    monkeypatch.delenv("RESOURCESPATH", raising=False)
    monkeypatch.delenv("PATH_BIN", raising=False)
    candidates = retune._rscli_candidates()
    as_str = [str(p) for p in candidates]
    assert len(as_str) == len(set(as_str)), "candidates must be de-duplicated"
    assert str(retune.RSCLI) in as_str


def test_rscli_candidates_honors_resourcespath_first(monkeypatch):
    monkeypatch.setenv("RESOURCESPATH", "/app/resources")
    monkeypatch.delenv("RSCLI_PATH", raising=False)
    candidates = retune._rscli_candidates()
    assert candidates[0] == Path("/app/resources") / "bin" / "rscli" / "RsCli"


def test_require_rscli_raises_when_none_exist(monkeypatch, tmp_path):
    # Point every discovery hook at non-existent paths.
    monkeypatch.setenv("RSCLI_PATH", str(tmp_path / "nope" / "RsCli"))
    monkeypatch.setenv("RESOURCESPATH", str(tmp_path / "res"))
    monkeypatch.setenv("PATH_BIN", str(tmp_path / "pb"))
    monkeypatch.setattr(retune, "RSCLI", tmp_path / "rscli" / "RsCli")
    with pytest.raises(RuntimeError, match="RsCli is required"):
        retune._require_rscli()


def test_require_rscli_returns_first_existing(monkeypatch, tmp_path):
    real = tmp_path / "rscli" / "RsCli"
    real.parent.mkdir(parents=True)
    real.write_text("#!/bin/sh\n")
    real.chmod(0o755)
    monkeypatch.setenv("RSCLI_PATH", str(real))
    monkeypatch.delenv("RESOURCESPATH", raising=False)
    monkeypatch.delenv("PATH_BIN", raising=False)
    assert retune._require_rscli() == real


def test_require_rscli_skips_directories_and_non_executables(monkeypatch, tmp_path):
    # A directory named like the binary must not be accepted...
    as_dir = tmp_path / "res" / "bin" / "rscli" / "RsCli"
    as_dir.mkdir(parents=True)
    monkeypatch.setenv("RESOURCESPATH", str(tmp_path / "res"))
    # ...nor a present-but-non-executable file.
    non_exec = tmp_path / "rscli" / "RsCli"
    non_exec.parent.mkdir(parents=True)
    non_exec.write_text("#!/bin/sh\n")
    non_exec.chmod(0o644)
    monkeypatch.setenv("RSCLI_PATH", str(non_exec))
    monkeypatch.setattr(retune, "RSCLI", tmp_path / "missing" / "RsCli")
    monkeypatch.delenv("PATH_BIN", raising=False)
    with pytest.raises(RuntimeError, match="RsCli is required"):
        retune._require_rscli()


# ── rubberband-capable ffmpeg resolution ──────────────────────────────────
# Retune pitch-shifts with ffmpeg's `rubberband` filter, which the static
# macOS arm64 ffmpeg builds omit. The resolver prefers an env override, then
# the bundled Intel `ffmpeg-rubberband` (Rosetta), then the default ffmpeg —
# picking the first whose `-filters` actually lists rubberband.

from types import SimpleNamespace

# `ffmpeg -filters` rows: "<flags> <name> <io> <description>". The description
# of rubberband contains "pitch-shifting" but NOT the bare token, so a correct
# parser keys on the name column, not a substring match.
_FILTERS_WITH_RB = (
    "Filters:\n"
    " T.. atrim            A->A       Pick one continuous section.\n"
    " ..C rubberband       A->A       Apply time-stretching and pitch-shifting.\n"
    " ... volume           A->A       Change input volume.\n"
)
_FILTERS_NO_RB = (
    "Filters:\n"
    " T.. atrim            A->A       Pick one continuous section.\n"
    " ... volume           A->A       Change input volume.\n"
)


def _fake_run(rb_paths=(), fail_paths=(), oserror_paths=()):
    """Build a subprocess.run stub keyed on the ffmpeg path being probed."""
    rb, fail, oserr = set(rb_paths), set(fail_paths), set(oserror_paths)

    def run(cmd, *args, **kwargs):
        binpath = cmd[0]
        if binpath in oserr:
            raise OSError("No such file or directory")
        if binpath in fail:
            # e.g. Intel binary on a Rosetta-less Mac: "Bad CPU type".
            return SimpleNamespace(returncode=1, stdout="", stderr="Bad CPU type in executable")
        out = _FILTERS_WITH_RB if binpath in rb else _FILTERS_NO_RB
        return SimpleNamespace(returncode=0, stdout=out, stderr="")

    return run


@pytest.fixture(autouse=True)
def _clear_rb_cache():
    # _ffmpeg_has_rubberband is lru_cached by binary path; clear between tests
    # so a fake result from one test can't leak into the next.
    retune._ffmpeg_has_rubberband.cache_clear()
    yield
    retune._ffmpeg_has_rubberband.cache_clear()


def test_has_rubberband_true_when_listed(monkeypatch):
    monkeypatch.setattr(retune.subprocess, "run", _fake_run(rb_paths=["/x/ffmpeg"]))
    assert retune._ffmpeg_has_rubberband("/x/ffmpeg") is True


def test_has_rubberband_false_when_absent(monkeypatch):
    monkeypatch.setattr(retune.subprocess, "run", _fake_run(rb_paths=[]))
    assert retune._ffmpeg_has_rubberband("/x/ffmpeg") is False


def test_has_rubberband_false_on_nonzero_exit(monkeypatch):
    # Intel ffmpeg launched on an arm64 Mac without Rosetta exits non-zero.
    monkeypatch.setattr(retune.subprocess, "run", _fake_run(fail_paths=["/x/ffmpeg-rubberband"]))
    assert retune._ffmpeg_has_rubberband("/x/ffmpeg-rubberband") is False


def test_has_rubberband_false_on_oserror(monkeypatch):
    monkeypatch.setattr(retune.subprocess, "run", _fake_run(oserror_paths=["/nope/ffmpeg"]))
    assert retune._ffmpeg_has_rubberband("/nope/ffmpeg") is False


def test_pitch_ffmpeg_prefers_env_override(monkeypatch):
    monkeypatch.setenv("FFMPEG_RUBBERBAND", "/env/ffmpeg")
    monkeypatch.setattr(retune, "_bundled_bin_dir", lambda: None)
    monkeypatch.setattr(retune, "_ffmpeg_cmd", lambda: "/default/ffmpeg")
    monkeypatch.setattr(retune.subprocess, "run",
                        _fake_run(rb_paths=["/env/ffmpeg", "/default/ffmpeg"]))
    assert retune._pitch_shift_ffmpeg() == "/env/ffmpeg"


def test_pitch_ffmpeg_falls_through_env_without_rubberband(monkeypatch):
    # Env override is set but lacks rubberband -> skip it, use the default.
    monkeypatch.setenv("FFMPEG_RUBBERBAND", "/env/ffmpeg")
    monkeypatch.setattr(retune, "_bundled_bin_dir", lambda: None)
    monkeypatch.setattr(retune, "_ffmpeg_cmd", lambda: "/default/ffmpeg")
    monkeypatch.setattr(retune.subprocess, "run", _fake_run(rb_paths=["/default/ffmpeg"]))
    assert retune._pitch_shift_ffmpeg() == "/default/ffmpeg"


def test_pitch_ffmpeg_uses_bundled_when_default_lacks_rubberband(monkeypatch, tmp_path):
    # The macOS arm64 case: native default ffmpeg has no rubberband, the
    # bundled Intel ffmpeg-rubberband does -> pick the bundled one.
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    rb = bin_dir / "ffmpeg-rubberband"
    rb.write_text("#!/bin/sh\n")
    rb.chmod(0o755)
    monkeypatch.delenv("FFMPEG_RUBBERBAND", raising=False)
    monkeypatch.setattr(retune, "_bundled_bin_dir", lambda: bin_dir)
    monkeypatch.setattr(retune, "_ffmpeg_cmd", lambda: "/default/ffmpeg")
    monkeypatch.setattr(retune.subprocess, "run", _fake_run(rb_paths=[str(rb)]))
    assert retune._pitch_shift_ffmpeg() == str(rb)


def test_pitch_ffmpeg_uses_default_when_no_override_or_bundle(monkeypatch):
    # macOS x64 / Windows / Linux: default ffmpeg already has rubberband.
    monkeypatch.delenv("FFMPEG_RUBBERBAND", raising=False)
    monkeypatch.setattr(retune, "_bundled_bin_dir", lambda: None)
    monkeypatch.setattr(retune, "_ffmpeg_cmd", lambda: "/default/ffmpeg")
    monkeypatch.setattr(retune.subprocess, "run", _fake_run(rb_paths=["/default/ffmpeg"]))
    assert retune._pitch_shift_ffmpeg() == "/default/ffmpeg"


def test_pitch_ffmpeg_none_when_nothing_has_rubberband(monkeypatch, tmp_path):
    # arm64 Mac without Rosetta: bundled Intel binary won't run, native lacks
    # rubberband -> no candidate qualifies -> None (caller raises a clear error).
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    rb = bin_dir / "ffmpeg-rubberband"
    rb.write_text("#!/bin/sh\n")
    rb.chmod(0o755)
    monkeypatch.delenv("FFMPEG_RUBBERBAND", raising=False)
    monkeypatch.setattr(retune, "_bundled_bin_dir", lambda: bin_dir)
    monkeypatch.setattr(retune, "_ffmpeg_cmd", lambda: "/default/ffmpeg")
    monkeypatch.setattr(retune.subprocess, "run",
                        _fake_run(rb_paths=[], fail_paths=[str(rb)]))
    assert retune._pitch_shift_ffmpeg() is None


def test_no_rubberband_message_mentions_rosetta_on_apple_silicon(monkeypatch):
    monkeypatch.setattr(retune.sys, "platform", "darwin")
    monkeypatch.setattr(retune.platform, "machine", lambda: "arm64")
    msg = retune._no_rubberband_message()
    assert "Rosetta" in msg and "install-rosetta" in msg


def test_no_rubberband_message_generic_off_apple_silicon(monkeypatch):
    monkeypatch.setattr(retune.sys, "platform", "linux")
    monkeypatch.setattr(retune.platform, "machine", lambda: "x86_64")
    msg = retune._no_rubberband_message()
    assert "librubberband" in msg and "Rosetta" not in msg
