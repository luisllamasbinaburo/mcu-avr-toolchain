// The bundled AVR objects omit WInterrupts. This Uno-only implementation
// connects the two external interrupt vectors to the Arduino callbacks.
#pragma once
#include <Arduino.h>

namespace {
  void (*volatile handlers[2])() = {};
}

void attachInterrupt(uint8_t n, void (*callback)(), int mode) {
  if (n > 1 || !callback || mode < LOW || mode > RISING) return;
  const uint8_t saved = SREG;
  cli();
  handlers[n] = callback;
  const uint8_t shift = 2 * n;
  EICRA = (EICRA & ~(3 << shift)) | (mode << shift);
  EIFR = _BV(n);
  EIMSK |= _BV(n);
  SREG = saved;
}

void detachInterrupt(uint8_t n) {
  if (n > 1) return;
  EIMSK &= ~_BV(n);
  handlers[n] = nullptr;
}

ISR(INT0_vect) { if (handlers[0]) handlers[0](); }
ISR(INT1_vect) { if (handlers[1]) handlers[1](); }
