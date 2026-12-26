#pragma once
#include <Arduino.h>
// MCU Lab subset, up to 64 RGB LEDs at 800 kHz. Send actual GPIO pulses.
#define NEO_GRB 0
#define NEO_RGB 1
#define NEO_KHZ800 0
class Adafruit_NeoPixel {
  uint8_t bytes[192] = {}, count, pin, rgb, brightness = 255;
public:
  Adafruit_NeoPixel(uint16_t n, uint8_t p, uint8_t order = NEO_GRB)
    : count(n > 64 ? 64 : n), pin(p), rgb(order & 1) {}
  void begin() { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
  uint16_t numPixels() const { return count; }
  uint8_t getBrightness() const { return brightness; }
  uint8_t* getPixels() { return bytes; }
  void setPin(uint8_t p) { pin = p; begin(); }
  void updateLength(uint16_t n) { count = n>64 ? 64 : n; clear(); }
  uint32_t getPixelColor(uint16_t i) const {
    if (i>=count) return 0;
    return Color(bytes[3*i+!rgb], bytes[3*i+rgb], bytes[3*i+2]);
  }
  static uint32_t ColorHSV(uint16_t h, uint8_t s=255, uint8_t v=255) {
    uint16_t x = (uint32_t(h)*1530)>>16;
    uint8_t a = x%255, b = 255-a;
    uint8_t table[] = {255,b,0,0,a,255,255,b,0,0,a,255};
    uint8_t i=x/255;
    auto scale = [=](uint16_t c) { return uint8_t(((255-s)+(c*s)/255)*uint32_t(v)/255); };
    return Color(scale(table[i]),scale(table[i+4]),scale(table[i+2]));
  }
  void rainbow(uint16_t first=0, int8_t loops=1, uint8_t sat=255, uint8_t val=255) {
    for(uint8_t i=0;i<count;i++) setPixelColor(i,ColorHSV(first+65536L*loops*i/count,sat,val));
  }
  void setBrightness(uint8_t value) { brightness = value; }
  static uint32_t Color(uint8_t r, uint8_t g, uint8_t b) {
    return (uint32_t(r) << 16) | (uint32_t(g) << 8) | b;
  }
  // Close to the 2.6 curve of the original without its table.
  static uint8_t gamma8(uint8_t v) { return uint32_t(v)*v/255*(153UL*v/255+102)/255; }
  static uint32_t gamma32(uint32_t c) { return Color(gamma8(c>>16),gamma8(c>>8),gamma8(c)); }
  void setPixelColor(uint16_t i, uint8_t r, uint8_t g, uint8_t b) {
    if (i >= count) return;
    bytes[3*i] = rgb ? r : g;
    bytes[3*i+1] = rgb ? g : r;
    bytes[3*i+2] = b;
  }
  void setPixelColor(uint16_t i, uint32_t c) { setPixelColor(i, c >> 16, c >> 8, c); }
  void fill(uint32_t color, uint16_t first = 0, uint16_t n = 0) {
    for (uint16_t i = first; i < count && (!n || i - first < n); i++) setPixelColor(i, color);
  }
  void clear() { fill(0); }
  void show() {
    if (pin >= NUM_DIGITAL_PINS) return;
    delayMicroseconds(80);
    volatile uint8_t *port = portOutputRegister(digitalPinToPort(pin));
    uint8_t saved = SREG;
    cli();
    uint8_t mask = digitalPinToBitMask(pin), hi = *port | mask, lo = *port & ~mask;
    for (uint8_t i=0; i<count*3; ++i) {
      uint8_t v = (uint16_t(bytes[i]) * (brightness+1)) >> 8;
      uint8_t bits = 8;
      asm volatile(
        "1: st %a[p], %[h]\n\t"
        "nop\n\tnop\n\tnop\n\t"
        "sbrs %[v],7\n\tst %a[p],%[l]\n\t"
        "nop\n\tnop\n\tnop\n\tnop\n\t"
        "st %a[p],%[l]\n\t"
        "lsl %[v]\n\tnop\n\tnop\n\tnop\n\tdec %[n]\n\tbrne 1b"
        : [v] "+&r"(v), [n] "+&r"(bits)
        : [p] "e"(port), [h] "r"(hi), [l] "r"(lo) : "memory", "cc");
    }
    SREG = saved;
  }
};
