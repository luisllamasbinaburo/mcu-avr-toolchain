#include "LiquidCrystal_I2C.h"

// PCF8574 wiring: P0 RS, P1 RW, P2 E, P3 backlight, P4-P7 D4-D7.
static const uint8_t ENABLE = 0x04;
static const uint8_t LIGHT = 0x08;

LiquidCrystal_I2C::LiquidCrystal_I2C(uint8_t address, uint8_t cols, uint8_t rows)
  : _address(address), _cols(cols), _rows(rows), _control(0x04), _entry(0x02), _light(0) {}

void LiquidCrystal_I2C::begin(uint8_t cols, uint8_t rows, uint8_t) {
  _cols = cols;
  _rows = rows;
  init();
}

void LiquidCrystal_I2C::init() {
  Wire.begin();
  delay(50);
  expander(0);
  // Reset sequence from the HD44780 data sheet, then 4-bit mode.
  nibble(0x30); delayMicroseconds(4500);
  nibble(0x30); delayMicroseconds(4500);
  nibble(0x30); delayMicroseconds(150);
  nibble(0x20);
  command(0x20 | (_rows > 1 ? 0x08 : 0));
  _control = 0x04;
  command(0x08 | _control);
  clear();
  _entry = 0x02;
  command(0x04 | _entry);
  home();
}

void LiquidCrystal_I2C::clear() { command(0x01); delayMicroseconds(2000); }
void LiquidCrystal_I2C::home() { command(0x02); delayMicroseconds(2000); }

void LiquidCrystal_I2C::setCursor(uint8_t col, uint8_t row) {
  static const uint8_t offsets[] = { 0x00, 0x40, 0x14, 0x54 };
  if (row >= _rows) row = _rows - 1;
  command(0x80 | (col + offsets[row & 3]));
}

void LiquidCrystal_I2C::createChar(uint8_t location, const uint8_t *charmap) {
  command(0x40 | ((location & 7) << 3));
  for (uint8_t i = 0; i < 8; i++) write(charmap[i]);
}
void LiquidCrystal_I2C::createChar(uint8_t location, uint8_t charmap[]) {
  createChar(location, (const uint8_t *)charmap);
}

void LiquidCrystal_I2C::backlight() { _light = LIGHT; expander(0); }
void LiquidCrystal_I2C::noBacklight() { _light = 0; expander(0); }

void LiquidCrystal_I2C::control(uint8_t mask, bool on) {
  if (on) _control |= mask; else _control &= ~mask;
  command(0x08 | _control);
}
void LiquidCrystal_I2C::entry(uint8_t mask, bool on) {
  if (on) _entry |= mask; else _entry &= ~mask;
  command(0x04 | _entry);
}

void LiquidCrystal_I2C::send(uint8_t value, uint8_t rs) {
  nibble((value & 0xF0) | rs);
  nibble((value << 4) | rs);
}
void LiquidCrystal_I2C::nibble(uint8_t bits) {
  expander(bits);
  expander(bits | ENABLE);
  delayMicroseconds(1);
  expander(bits & ~ENABLE);
  delayMicroseconds(50);
}
void LiquidCrystal_I2C::expander(uint8_t bits) {
  Wire.beginTransmission(_address);
  Wire.write((uint8_t)(bits | _light));
  Wire.endTransmission();
}
