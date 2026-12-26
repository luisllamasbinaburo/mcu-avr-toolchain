// Libraries a sketch can include. `headers` are the names people write.
// Objects are linked only when their library is used, because some of them
// (Servo, SoftwareSerial, Wire) install interrupt handlers.
const FONTS = ['Fonts/FreeSans9pt7b.h', 'Fonts/FreeSans12pt7b.h', 'Fonts/FreeSansBold12pt7b.h', 'Fonts/FreeMono9pt7b.h', 'Fonts/TomThumb.h'];
const BUSIO = ['Adafruit_BusIO_Register.h', 'Adafruit_GenericDevice.h', 'Adafruit_I2CDevice.h', 'Adafruit_I2CRegister.h', 'Adafruit_SPIDevice.h'];

export const libraries = {
  FastLED: { source: true, headers: ['FastLED.h'], objects: [], needs: ['NeoPixel'] },
  NeoPixel: { source: true, headers: ['Adafruit_NeoPixel.h'], objects: [] },
  Servo: { dir: '/libraries/Servo/src', headers: ['Servo.h'], extra: ['avr/ServoTimers.h'], objects: ['lib_Servo'] },
  Wire: { dir: '/arduino/libraries/Wire/src', headers: ['Wire.h', 'utility/twi.h'], objects: ['lib_Wire', 'lib_twi'] },
  SPI: { dir: '/arduino/libraries/SPI/src', headers: ['SPI.h'], objects: ['lib_SPI'] },
  // `source` libraries live in compiler/libraries and are compiled by the build.
  EEPROM: { source: true, headers: ['EEPROM.h'], system: ['avr/eeprom.h'], objects: ['avr_eeprom'] },
  SoftwareSerial: { source: true, headers: ['SoftwareSerial.h'], objects: ['SoftwareSerial'] },
  LiquidCrystal: { source: true, headers: ['LiquidCrystal.h'], objects: ['LiquidCrystal'] },
  LiquidCrystal_I2C: { source: true, headers: ['LiquidCrystal_I2C.h'], objects: ['LiquidCrystal_I2C'], needs: ['Wire'] },
  Stepper: { source: true, headers: ['Stepper.h'], objects: ['Stepper'] },
  Adafruit_BusIO: { dir: '/libraries/Adafruit_BusIO', headers: BUSIO, objects: ['lib_BusIO_Register', 'lib_I2CDevice', 'lib_SPIDevice'], needs: ['Wire', 'SPI'] },
  Adafruit_Sensor: { dir: '/libraries/Adafruit_Unified_Sensor', headers: ['Adafruit_Sensor.h'], objects: [] },
  DHT: { dir: '/libraries/DHT_sensor_library', headers: ['DHT.h'], objects: ['lib_DHT'] },
  Adafruit_GFX: { dir: '/libraries/Adafruit_GFX_Library', headers: ['Adafruit_GFX.h', ...FONTS], extra: ['gfxfont.h'], objects: ['lib_GFX'], needs: ['Adafruit_BusIO'] },
  Adafruit_SSD1306: { dir: '/libraries/Adafruit_SSD1306', headers: ['Adafruit_SSD1306.h'], objects: ['lib_SSD1306'], needs: ['Adafruit_GFX'] },
};
for (const [name, library] of Object.entries(libraries)) library.dir ??= '/libraries/' + name;

const byHeader = new Map(Object.entries(libraries).flatMap(([name, { headers, system = [] }]) => [...headers, ...system].map(header => [header, name])));

// The main header of each library, for error messages.
export const LIBRARIES = Object.values(libraries).map(({ headers }) => headers[0])
  .filter(header => !header.startsWith('Adafruit_BusIO') && header !== 'Adafruit_Sensor.h');

export function usedLibraries(source) {
  const used = new Set();
  const use = name => {
    if (used.has(name)) return;
    used.add(name);
    libraries[name].needs?.forEach(use);
  };
  for (const [, header] of source.matchAll(/^[ \t]*#[ \t]*include[ \t]*[<"]([^>"\n]+)[>"]/gm)) {
    if (byHeader.has(header)) use(byHeader.get(header));
  }
  return [...used].map(name => libraries[name]);
}
