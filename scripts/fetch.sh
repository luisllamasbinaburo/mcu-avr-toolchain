#!/usr/bin/env bash
# Downloads every source archive, checks its SHA-256 and unpacks it.
source "$(dirname "$0")/common.sh"
grep -v '^#' "$ROOT/sources.txt" | while read -r sum file url; do
  [[ -f "$SRC/$file" ]] || wget -q -O "$SRC/$file" "$url"
  echo "$sum  $SRC/$file" | sha256sum -c --quiet
done
cd "$SRC"
for name in gcc-7.3.0 binutils-2.42 gmp-6.2.1 mpfr-4.1.0; do [[ -d $name ]] || tar xf $name.tar.xz; done
[[ -d mpc-1.2.1 ]] || tar xf mpc-1.2.1.tar.gz
[[ -d toolchain ]] || { mkdir toolchain; tar xf avr-gcc-*.tar.bz2 -C toolchain --strip-components=1; }
[[ -d core ]] || { mkdir core; tar xf avr-1.8.7.tar.bz2 -C core --strip-components=1; }
mkdir -p libraries
for zip in *-[0-9]*.zip; do [[ -d "libraries/${zip%-*}" ]] || { unzip -q "$zip" -d libraries; mv "libraries/${zip%.zip}" "libraries/${zip%-*}"; }; done
[[ -f gcc-7.3.0/.patched ]] || { (cd gcc-7.3.0 && patch -s -p1 < ../atmel-patches-gcc.7.3.0-arduino2.patch && touch .patched); }
[[ -d "$WORK/emsdk" ]] || git clone -q --depth 1 -b $EMSDK_VERSION https://github.com/emscripten-core/emsdk.git "$WORK/emsdk"
"$WORK/emsdk/emsdk" install $EMSDK_VERSION > "$WORK/emsdk.log" 2>&1
"$WORK/emsdk/emsdk" activate $EMSDK_VERSION >> "$WORK/emsdk.log" 2>&1
echo "Sources ready"
