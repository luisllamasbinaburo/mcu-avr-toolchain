// HD44780 display behind a PCF8574 I2C expander. Written for the MCU Simulator
// with the same interface as the usual LiquidCrystal_I2C libraries.
#pragma once
#include <Arduino.h>
#include <Wire.h>

#define LCD_5x8DOTS 0x00
#define LCD_5x10DOTS 0x04

class LiquidCrystal_I2C : public Print {
public:
  LiquidCrystal_I2C(uint8_t address, uint8_t cols, uint8_t rows);
  void init();
  // Some versions of the library take no arguments and others repeat the size.
  void begin() { init(); }
  void begin(uint8_t cols, uint8_t rows, uint8_t charsize = LCD_5x8DOTS);

  void clear();
  void home();
  void setCursor(uint8_t col, uint8_t row);
  void display() { control(0x04, true); }
  void noDisplay() { control(0x04, false); }
  void cursor() { control(0x02, true); }
  void noCursor() { control(0x02, false); }
  void blink() { control(0x01, true); }
  void noBlink() { control(0x01, false); }
  void cursor_on() { cursor(); }
  void cursor_off() { noCursor(); }
  void blink_on() { blink(); }
  void blink_off() { noBlink(); }
  void scrollDisplayLeft() { command(0x18); }
  void scrollDisplayRight() { command(0x1C); }
  void leftToRight() { entry(0x02, true); }
  void rightToLeft() { entry(0x02, false); }
  void autoscroll() { entry(0x01, true); }
  void noAutoscroll() { entry(0x01, false); }
  void createChar(uint8_t location, uint8_t charmap[]);
  void createChar(uint8_t location, const uint8_t *charmap);

  void backlight();
  void noBacklight();
  void setBacklight(uint8_t on) { if (on) backlight(); else noBacklight(); }

  void command(uint8_t value) { send(value, 0); }
  virtual size_t write(uint8_t value) { send(value, 1); return 1; }
  size_t write(int value) { return write((uint8_t)value); }
  using Print::write;

private:
  uint8_t _address, _cols, _rows, _control, _entry, _light;
  void control(uint8_t mask, bool on);
  void entry(uint8_t mask, bool on);
  void send(uint8_t value, uint8_t rs);
  void nibble(uint8_t bits);
  void expander(uint8_t bits);
};
