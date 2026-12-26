# MCU AVR Toolchain

2026-12-26. The MCU AVR Toolchain project adapted the build recipes and the
browser compiler for the Arduino Uno. Distributed without warranty.
Project scripts and compiler integration: GPL-3.0-or-later. Original notices,
license texts and exceptions apply to third-party files. See LICENSES, the
individual source files and the generated NOTICES.txt.

* GCC 7.3.0 (cc1plus) with Arduino's Atmel patch and GNU Binutils 2.42
  (as, ld, objcopy): GPLv3 or later. Adapted for Emscripten by the configure
  options and JS filename adjustments in scripts/build-tools.sh. Recipes
  based on https://github.com/ajeetjain94608/avr-toolchain-wasm and
  https://github.com/startabit/avr-gcc-wasm. The GCC Runtime Library
  Exception 3.1 applies only to files carrying the exception.
* GMP 6.2.1, MPFR 4.1.0, MPC 1.2.1: see COPYING files, including LGPLv3.
  zlib 1.3.1: zlib license. Emscripten: MIT or NCSA. LLVM runtime components:
  Apache-2.0 with LLVM exceptions and individual notices. musl: see COPYRIGHT.
* Arduino AVR GCC 7.3.0-atmel3.6.1-arduino7 supplies libgcc, headers and the
  AVR5 linker script. avr-libc supplies libc, libm and startup code (BSD-style
  terms). Native recipes and patches are in arduino-toolchain.tar.gz.
* Arduino AVR core 1.8.7, Wire, Servo and the libraries listed in
  compiler/libraries/NOTICE.txt: see individual files, mainly LGPL-2.1-or-later.
  SPI is used under LGPL-2.1. You may modify these libraries, relink sketches
  and reverse engineer for debugging such changes. Rebuild from clean sources
  as described in README.md, editing extracted sources after fetch.sh, then
  compile the supplied sketch source again with the rebuilt Worker.
* Adafruit BusIO and DHT: MIT. Unified Sensor: Apache-2.0. GFX and SSD1306:
  BSD-style. The GFX font subset includes Tom Thumb (see BSD notice) and
  GNU FreeFont FreeSans and FreeMono (GPLv3+ with font exception, see
  FreeFont README and AUTHORS). Upstream bitmap headers are included as
  supplied, together with fontconvert and GNU FreeFont source outlines.
  The original conversion environment was not recorded by Adafruit.
