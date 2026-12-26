#!/usr/bin/env bash
# Collects headers and libraries for the ATmega328P, and compiles the Arduino core and libraries with
# Arduino's native avr-gcc: the same version as the WebAssembly one, with the IDE's flags and no LTO.
source "$(dirname "$0")/common.sh"
TC="$SRC/toolchain"; CORE="$SRC/core"; LIB="$SRC/libraries"; A="$DIST/assets"
if [[ -e "$A" ]]; then echo "Choose a fresh DIST for the new assets" >&2; exit 1; fi
mkdir -p "$A"/{fs,libs,ldscripts,objects}

headers() { # from, to
  (cd "$1" && find . \( -name '*.h' -o -name new \) -type f -not -path '*/examples/*' -print0 | sort -z | cpio0 "$A/fs$2")
}
cpio0() { while IFS= read -r -d '' file; do mkdir -p "$1/$(dirname "$file")"; cp "$file" "$1/$file"; done; }
headers "$TC/lib/gcc/avr/7.3.0/include" /sysroot/gcc/include
headers "$TC/avr/include" /sysroot/avr/include
# avr-libc has hundreds of register maps for other chips.
find "$A/fs/sysroot/avr/include/avr" -name 'io?*.h' ! -name iom328p.h -delete
headers "$CORE/cores/arduino" /arduino/core
headers "$CORE/variants/standard" /arduino/variant
for name in Wire SPI; do headers "$CORE/libraries/$name/src" "/arduino/libraries/$name/src"; done
for dir in "$LIB"/*/; do headers "$dir" "/libraries/$(basename "$dir")"; done

cp "$TC"/avr/lib/avr5/{crtatmega328p.o,libc.a,libm.a} "$TC/lib/gcc/avr/7.3.0/avr5/libgcc.a" "$A/libs/"
cp "$TC/avr/lib/ldscripts/avr5.xn" "$A/ldscripts/"

BOARD=(-c -Os -w -ffunction-sections -fdata-sections -mmcu=atmega328p -DF_CPU=16000000L -DARDUINO=10819 -DARDUINO_AVR_UNO -DARDUINO_ARCH_AVR
  -I"$CORE/cores/arduino" -I"$CORE/variants/standard" -I"$CORE/libraries/Wire/src" -I"$CORE/libraries/Wire/src/utility" -I"$CORE/libraries/SPI/src"
  -I"$LIB/Servo/src" -I"$LIB/DHT_sensor_library" -I"$LIB/Adafruit_GFX_Library" -I"$LIB/Adafruit_SSD1306" -I"$LIB/Adafruit_BusIO" -I"$LIB/Adafruit_Unified_Sensor")
object() { # source, name
  local out="$A/objects/$2.o"
  case "$1" in
    *.c) "$TC/bin/avr-gcc" "${BOARD[@]}" -std=gnu11 "$1" -o "$out" ;;
    *.S) "$TC/bin/avr-gcc" "${BOARD[@]}" -x assembler-with-cpp "$1" -o "$out" ;;
    *) "$TC/bin/avr-g++" "${BOARD[@]}" -std=gnu++11 -fpermissive -fno-exceptions -fno-threadsafe-statics -fno-rtti -fno-enforce-eh-specs "$1" -o "$out" ;;
  esac
}
for name in hooks.c wiring.c wiring_analog.c wiring_digital.c wiring_pulse.c wiring_shift.c main.cpp abi.cpp new.cpp \
  HardwareSerial.cpp HardwareSerial0.cpp Print.cpp Stream.cpp Tone.cpp WMath.cpp WString.cpp; do
  object "$CORE/cores/arduino/$name" "core_${name%.*}"
done
object "$CORE/cores/arduino/wiring_pulse.S" core_wiring_pulse_asm
object "$CORE/libraries/Wire/src/Wire.cpp" lib_Wire
object "$CORE/libraries/Wire/src/utility/twi.c" lib_twi
object "$CORE/libraries/SPI/src/SPI.cpp" lib_SPI
object "$LIB/Servo/src/avr/Servo.cpp" lib_Servo
object "$LIB/DHT_sensor_library/DHT.cpp" lib_DHT
object "$LIB/Adafruit_BusIO/Adafruit_BusIO_Register.cpp" lib_BusIO_Register
object "$LIB/Adafruit_BusIO/Adafruit_I2CDevice.cpp" lib_I2CDevice
object "$LIB/Adafruit_BusIO/Adafruit_SPIDevice.cpp" lib_SPIDevice
object "$LIB/Adafruit_GFX_Library/Adafruit_GFX.cpp" lib_GFX
object "$LIB/Adafruit_SSD1306/Adafruit_SSD1306.cpp" lib_SSD1306

python3 - "$A" <<'P'
import json, os, sys
root = sys.argv[1]
files = lambda name: sorted('/' + os.path.relpath(os.path.join(d, f), os.path.join(root, name)).replace(os.sep, '/')
                            for d, _, fs in os.walk(os.path.join(root, name)) for f in fs)
json.dump({'headerFiles': files('fs'), 'objects': ['/objects' + f for f in files('objects')],
           'libs': ['/libs' + f for f in files('libs')]}, open(os.path.join(root, 'manifest.json'), 'w'), indent=1)
P
echo "Assets ready: $(find "$A" -type f | wc -l) files"
