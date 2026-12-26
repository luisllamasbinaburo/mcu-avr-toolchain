// The toolchain package does not bring the avr-libc EEPROM routines, which
// live in a per-chip archive. These are the ones declared in <avr/eeprom.h>.
#include <avr/io.h>
#include <avr/interrupt.h>
#include <avr/eeprom.h>

extern "C" {

uint8_t eeprom_read_byte(const uint8_t *address) {
  while (EECR & _BV(EEPE));
  EEAR = (uint16_t)address;
  EECR |= _BV(EERE);
  return EEDR;
}

void eeprom_write_byte(uint8_t *address, uint8_t value) {
  while (EECR & _BV(EEPE));
  const uint8_t saved = SREG;
  cli();
  EECR = 0;
  EEAR = (uint16_t)address;
  EEDR = value;
  // EEPE has to follow EEMPE within four cycles.
  EECR |= _BV(EEMPE);
  EECR |= _BV(EEPE);
  SREG = saved;
}

void eeprom_update_byte(uint8_t *address, uint8_t value) {
  if (eeprom_read_byte(address) != value) eeprom_write_byte(address, value);
}

void eeprom_read_block(void *target, const void *source, size_t size) {
  for (size_t i = 0; i < size; i++) ((uint8_t *)target)[i] = eeprom_read_byte((const uint8_t *)source + i);
}
void eeprom_write_block(const void *source, void *target, size_t size) {
  for (size_t i = 0; i < size; i++) eeprom_write_byte((uint8_t *)target + i, ((const uint8_t *)source)[i]);
}
void eeprom_update_block(const void *source, void *target, size_t size) {
  for (size_t i = 0; i < size; i++) eeprom_update_byte((uint8_t *)target + i, ((const uint8_t *)source)[i]);
}

#define EEPROM_TYPE(name, type) \
  type eeprom_read_##name(const type *address) { type value; eeprom_read_block(&value, address, sizeof value); return value; } \
  void eeprom_write_##name(type *address, type value) { eeprom_write_block(&value, address, sizeof value); } \
  void eeprom_update_##name(type *address, type value) { eeprom_update_block(&value, address, sizeof value); }
EEPROM_TYPE(word, uint16_t)
EEPROM_TYPE(dword, uint32_t)
EEPROM_TYPE(float, float)

}
