# Drum School — Slopsmith plugin

Progressive drum lessons for Slopsmith: twelve short (1–2 minute) play-along
tracks that teach core drum skills from a first steady beat to a full
mini-song, with per-drummer progress tracking for the whole household.

Bundled with Slopsmith core; also designed to work standalone — copy this
directory into any Slopsmith install's plugins folder (or publish it as its
own repo, e.g. `slopsmith-plugin-drum-school`).

## What it does

- **Generates its own lesson content.** On first run (or via the Install
  button on the Drum School screen) the plugin synthesizes twelve lesson
  sloppaks — drum chart (`drum_tab.json`, the `lib/drums.py` vocabulary),
  a synthesized play-along guide track, sections, beats — into
  `DLC_DIR/tutorials-builtin/drum-school-v1/`. That path is core's exercise
  convention: playable by the highway, hidden from the library grid.
  Requires ffmpeg on the server (always present in the Docker image and
  desktop bundles).
- **Curriculum with progression points.** Five levels — Foundations, Grooves,
  Toms & Fills, Independence & Dynamics, Advanced. Each lesson is built from
  named sections that step up one idea at a time (hats only → hats+snare →
  full beat), and each ends with a rating: pass a lesson (≥1 star) to unlock
  the next. Stars: 1 = made it through, 2 = solid, 3 = nailed it.
- **Household profiles.** No accounts in Slopsmith, so Drum School keeps its
  own named progress tracks server-side (`CONFIG_DIR/drum_school/`), shared
  across every browser/tablet in the house. Add one per kid (and one for
  yourself). Not an auth boundary — just friendly progress separation.
- **Works with or without a drum highway.** Every lesson ships both the
  modern `drum_tab.json` chart **and** a fallback arrangement that maps the
  kit onto the stock 6-lane highway (kick/snare/hats/toms/crashes/ride), so
  lessons are playable out of the box. With
  [slopsmith-plugin-drums](https://github.com/slopsmith/slopsmith-plugin-drums)
  installed you get the real lane-based drum view plus USB-MIDI e-kit input
  (Alesis and other GM-compatible kits) with hit scoring.

## E-kit integration

Any class-compliant USB MIDI kit (Alesis Nitro/Surge/Strike, Roland TD, etc.)
works through the drums plugin's Web-MIDI input. Scoring plugins can pre-fill
the post-lesson rating by emitting:

```js
window.slopsmith.emit('drum_school:score', { accuracy: 87.5 }); // 0–100
```

before the song ends. ≥75% suggests 2 stars, ≥92% suggests 3.

## Curriculum

| # | Lesson | Level | Teaches |
|---|--------|-------|---------|
| 01 | Keeping Time | Foundations | steady pulse, alternating hands |
| 02 | Boom & Crack | Foundations | kick technique, backbeat |
| 03 | The Money Beat | Foundations | the classic rock beat, limb coordination |
| 04 | Kick It Around | Grooves | kick variations |
| 05 | Open Up | Grooves | open hi-hat accents |
| 06 | Four on the Floor | Grooves | dance beat, endurance |
| 07 | Around the Kit | Toms & Fills | tom control |
| 08 | First Fills | Toms & Fills | 4-bar phrases, fills, crash landings |
| 09 | Ghosts & Accents | Independence & Dynamics | dynamics, ghost notes |
| 10 | Ride the Wave | Independence & Dynamics | ride/bell, syncopated kick |
| 11 | Sixteenth Sense | Advanced | 16th notes, two-handed hats, flams |
| 12 | Graduation Groove | Advanced | song form, half-time, cymbal chokes |

Regenerate outside the server (development):

```bash
python plugins/drum_school/lessons.py /path/to/out [ffmpeg]
```

## API

- `GET  /api/plugins/drum_school/status` — curriculum + install state
- `POST /api/plugins/drum_school/install` — (re)build the lesson pack
- `GET/POST /api/plugins/drum_school/profiles` — profiles + progress
  (`create` / `select` / `delete` / `record` / `reset_all`)

## License

AGPL-3.0-only, same as Slopsmith core.
