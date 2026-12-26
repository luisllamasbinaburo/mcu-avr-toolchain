#!/usr/bin/env bash
# Builds cc1plus (GCC 7.3.0 with Arduino's patch) and as, ld and objcopy (binutils 2.42) as WebAssembly.
# Based on the recipes of https://github.com/ajeetjain94608/avr-toolchain-wasm and
# https://github.com/startabit/avr-gcc-wasm (both GPL-3.0).
#   scripts/build-tools.sh [binutils|hostlibs|gcc|install]...
source "$(dirname "$0")/common.sh"
source "$WORK/emsdk/emsdk_env.sh" > /dev/null 2>&1
# ES modules with a factory: the page makes one instance per run and drops it.
LINK="-O2 -sALLOW_MEMORY_GROWTH=1 -sMODULARIZE=1 -sEXPORT_ES6=1 -sFORCE_FILESYSTEM=1 -sINVOKE_RUN=0 -sEXIT_RUNTIME=1 \
-sENVIRONMENT=web,worker,node -sEXPORTED_RUNTIME_METHODS=FS,callMain -sSTACK_SIZE=8MB"
BUILD=x86_64-pc-linux-gnu
HOST=i686-pc-linux-gnu # 32 bits, like wasm32
LIBS="$WORK/hostlibs"
# Emscripten's libc has these. libiberty guesses otherwise when cross-compiling.
export ac_cv_func_psignal=yes ac_cv_func_strsignal=yes

binutils() {
  mkdir -p "$WORK/binutils"; cd "$WORK/binutils"
  emconfigure "$SRC/binutils-2.42/configure" --build=$BUILD --host=$HOST --target=avr --prefix=/sysroot \
    --disable-nls --disable-werror --disable-gdb --disable-gdbserver --disable-sim --disable-gprof --disable-gprofng \
    --disable-plugins --disable-shared --enable-static --disable-libctf --without-zstd --without-debuginfod \
    CC_FOR_BUILD=gcc CFLAGS=-O2 LDFLAGS="$LINK" > configure.log 2>&1
  emmake make -j"$JOBS" MAKEINFO=true all-gas all-ld all-binutils > make.log 2>&1
}
hostlib() { # name, configure options
  local name=$1; shift
  mkdir -p "$WORK/$name"; cd "$WORK/$name"
  emconfigure "$SRC/$name/configure" --host=none --build=$BUILD --disable-shared --enable-static --prefix="$LIBS" "$@" > configure.log 2>&1
  emmake make -j"$JOBS" MAKEINFO=true install > make.log 2>&1
}
hostlibs() {
  hostlib gmp-6.2.1 --disable-assembly CC_FOR_BUILD=gcc
  hostlib mpfr-4.1.0 --with-gmp="$LIBS"
  hostlib mpc-1.2.1 --with-gmp="$LIBS" --with-mpfr="$LIBS"
}
gcc() {
  mkdir -p "$WORK/gcc"; cd "$WORK/gcc"
  # Same options as Arduino's avr-gcc, minus the parts that need processes or plugins.
  [[ -f Makefile ]] || emconfigure "$SRC/gcc-7.3.0/configure" --build=$BUILD --host=$HOST --target=avr --prefix=/sysroot \
    --enable-fixed-point --enable-languages=c,c++ --disable-nls --disable-libssp --disable-libada --disable-shared \
    --with-avrlibc=yes --with-dwarf2 --disable-doc --disable-plugin --disable-lto --without-isl --disable-bootstrap \
    --with-gmp="$LIBS" --with-mpfr="$LIBS" --with-mpc="$LIBS" CC_FOR_BUILD=gcc CXX_FOR_BUILD=g++ \
    CFLAGS=-O2 CXXFLAGS="-O2 -std=gnu++98 -Wno-register -Wno-deprecated" LDFLAGS="$LINK" > configure.log 2>&1
  emmake make -j"$JOBS" MAKEINFO=true configure-gcc all-libiberty all-libcpp all-libdecnumber all-libbacktrace \
    all-build-libiberty all-build-libcpp all-build-fixincludes > make-libs.log 2>&1
  # GCC's own generator programs run on this machine.
  emmake make -j"$JOBS" -C gcc cc1plus MAKEINFO=true CC_FOR_BUILD=gcc CXX_FOR_BUILD=g++ CFLAGS_FOR_BUILD=-O2 \
    CXXFLAGS_FOR_BUILD="-O2 -std=gnu++11" LDFLAGS_FOR_BUILD= ZLIB=-sUSE_ZLIB=1 > make.log 2>&1
}
install() {
  mkdir -p "$DIST/tools"; cd "$DIST/tools"
  put() { cp "$WORK/$2" "$1.mjs"; cp "$WORK/$2.wasm" "$1.wasm"; }
  put cc1plus gcc/gcc/cc1plus
  put avr-as binutils/gas/as-new
  put avr-ld binutils/ld/ld-new
  put avr-objcopy binutils/binutils/objcopy
  # The JavaScript names the wasm file after the original program.
  sed -i 's/as-new\.wasm/avr-as.wasm/g' avr-as.mjs
  sed -i 's/ld-new\.wasm/avr-ld.wasm/g' avr-ld.mjs
  sed -i 's/objcopy\.wasm/avr-objcopy.wasm/g' avr-objcopy.mjs
}
for stage in "${@:-all}"; do
  if [[ $stage == all ]]; then binutils; hostlibs; gcc; install; else "$stage"; fi
  echo "$stage done"
done
