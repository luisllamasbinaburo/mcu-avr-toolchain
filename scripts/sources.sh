#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
cd "$ROOT"
mkdir -p "$DIST"
EM="$WORK/emsdk/upstream/emscripten"
GFX=libraries/Adafruit_GFX_Library
(cd "$SRC" && awk '!/^#/ && NF==3 {print $1"  "$2}' "$ROOT/sources.txt" | sha256sum --check --quiet)
{
  cat NOTICE.md compiler/libraries/NOTICE.txt sources.txt
  for f in "$SRC/gcc-7.3.0"/COPYING* "$SRC/binutils-2.42"/COPYING* \
    "$SRC"/{gmp-6.2.1,mpfr-4.1.0,mpc-1.2.1}/COPYING* \
    "$SRC"/libraries/*/[Ll][Ii][Cc][Ee][Nn]* "$SRC"/toolchain/avr/include/avr/{iom328p,version}.h \
    "$SRC"/toolchain/avr/lib/ldscripts/avr5.xn "$SRC"/core/cores/arduino/Arduino.h; do
    echo "---- ${f#$SRC/} ----"
    cat "$f"
  done
  sed -n '1,/^\*\//p' "$SRC/$GFX/Fonts/TomThumb.h"
  tar xOf "$SRC/freefont-src-20120503.tar.gz" freefont-20120503/{README,AUTHORS,COPYING}
  tar xOf "$SRC/avr-libc.tar.bz2" libc/avr-libc/LICENSE
  tar xOf "$SRC/zlib-1.3.1.tar.gz" zlib-1.3.1/LICENSE
  cat "$EM"/{LICENSE,AUTHORS} "$EM"/system/lib/{libc/musl/COPYRIGHT,compiler-rt/LICENSE.TXT,libcxx/LICENSE.TXT,libcxxabi/LICENSE.TXT,llvm-libc/LICENSE.TXT}
} > "$DIST/NOTICES.txt"
# Keep the source subset of the Arduino core and GFX, avoiding unrelated
# firmware, drivers and fonts. The native compiler is a build prerequisite.
mapfile -t sources < <(awk '!/^#/ && NF==3 && $2 !~ /^(avr-gcc-|avr-1[.]|Adafruit_GFX_Library-)/ {print $2}' sources.txt)
tar -cf "$DIST/avr-sources.tar" scripts compiler LICENSE LICENSES NOTICE.md package.json package-lock.json sources.txt README.md \
  -C "$DIST" NOTICES.txt \
  -C "$SRC" "${sources[@]}" core/cores/arduino core/variants/standard core/libraries/{Wire,SPI}/src \
  "$GFX"/{Adafruit_GFX.cpp,Adafruit_GFX.h,gfxfont.h,glcdfont.c,license.txt,README.md,fontconvert} \
  "$GFX"/Fonts/{FreeSans9pt7b,FreeSans12pt7b,FreeSansBold12pt7b,FreeMono9pt7b,TomThumb}.h \
  -C "$WORK/emsdk/upstream" emscripten/{LICENSE,AUTHORS,src,system/lib,system/include,emscripten-version.txt}
(cd "$DIST" && sha256sum avr-sources.tar NOTICES.txt tools/*.wasm tools/*.mjs assets/manifest.json > SHA256SUMS)
