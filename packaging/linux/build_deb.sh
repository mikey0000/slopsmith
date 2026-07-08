#!/usr/bin/env bash
# Build a Debian package from a bundle produced by packaging/build.py.
#
#   bash packaging/linux/build_deb.sh <bundle_dir> <version> <output_dir>
#
# Layout: the whole portable bundle lands in /opt/slopsmith, with a thin
# /usr/bin/slopsmith wrapper, a desktop entry, and an icon. The bundled
# CPython/ffmpeg are self-contained; only vgmstream-cli's dynamic codec
# libraries are declared as Depends.
set -euo pipefail

BUNDLE_DIR=${1:?usage: build_deb.sh <bundle_dir> <version> <output_dir>}
VERSION=${2:?missing version}
OUTPUT_DIR=${3:?missing output dir}
ARCH=amd64
HERE=$(cd "$(dirname "$0")" && pwd)

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

mkdir -p \
  "$STAGE/opt/slopsmith" \
  "$STAGE/usr/bin" \
  "$STAGE/usr/share/applications" \
  "$STAGE/usr/share/icons/hicolor/scalable/apps" \
  "$STAGE/usr/share/doc/slopsmith" \
  "$STAGE/DEBIAN"

cp -a "$BUNDLE_DIR"/. "$STAGE/opt/slopsmith/"

cat > "$STAGE/usr/bin/slopsmith" <<'EOF'
#!/bin/sh
exec /opt/slopsmith/slopsmith "$@"
EOF
chmod 0755 "$STAGE/usr/bin/slopsmith"

install -m 0644 "$HERE/slopsmith.desktop" "$STAGE/usr/share/applications/slopsmith.desktop"
install -m 0644 "$HERE/slopsmith.svg" "$STAGE/usr/share/icons/hicolor/scalable/apps/slopsmith.svg"
install -m 0644 "$BUNDLE_DIR/LICENSE.txt" "$STAGE/usr/share/doc/slopsmith/copyright"

INSTALLED_SIZE=$(du -sk "$STAGE" --exclude=DEBIAN | cut -f1)

cat > "$STAGE/DEBIAN/control" <<EOF
Package: slopsmith
Version: $VERSION
Section: sound
Priority: optional
Architecture: $ARCH
Installed-Size: $INSTALLED_SIZE
Depends: libc6, libmpg123-0, libvorbisfile3, libspeex1, libopus0
Recommends: fluidsynth, fluid-soundfont-gm
Maintainer: Slopsmith contributors <noreply@github.com>
Homepage: https://github.com/mikey0000/slopsmith
Description: Rocksmith 2014 CDLC browser, player and practice tool
 Self-hosted web app for browsing, playing, and practicing Rocksmith 2014
 Custom DLC and open-format Sloppak songs. This package bundles its own
 Python runtime, ffmpeg and vgmstream — run 'slopsmith' and the web UI
 opens at http://127.0.0.1:8000.
EOF

mkdir -p "$OUTPUT_DIR"
DEB="$OUTPUT_DIR/slopsmith_${VERSION}_${ARCH}.deb"
# gzip: the payload is already mostly-compressed (CPython stdlib, static
# ffmpeg); xz would spend minutes for marginal gains.
dpkg-deb --build --root-owner-group -Zgzip "$STAGE" "$DEB"
echo "built $DEB"
