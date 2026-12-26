#pragma once
#include <Adafruit_NeoPixel.h>
// MCU Lab compatibility subset for WS2812B strips on Uno.
struct WS2812B {};
using WS2812 = WS2812B;
using NEOPIXEL = WS2812B;
enum EOrder { GRB, RGB };
// Color correction has no effect on the simulated strip.
enum LEDColorCorrection { TypicalSMD5050=0xffb0f0, TypicalLEDStrip=0xffb0f0, UncorrectedColor=0xffffff };
inline uint8_t scale8(uint8_t v,uint8_t by){ return (uint16_t(v)*(by+1))>>8; }
inline uint8_t qadd8(uint8_t a,uint8_t b){ uint16_t s=uint16_t(a)+b; return s>255 ? 255 : s; }
inline uint8_t qsub8(uint8_t a,uint8_t b){ return a>b ? a-b : 0; }
inline uint8_t random8(){ return random(256); }
inline uint8_t random8(uint8_t top){ return random(top); }
inline uint8_t random8(uint8_t low,uint8_t top){ return random(low,top); }
inline uint16_t random16(){ return random(65536L); }
inline uint16_t random16(uint16_t top){ return random(top); }
struct CHSV {
  uint8_t h=0,s=0,v=0;
  CHSV(){}
  CHSV(uint8_t h, uint8_t s, uint8_t v):h(h),s(s),v(v){}
};
struct CRGB {
  uint8_t r,g,b;
  enum { Red=0xff0000, Green=0x008000, Blue=255, White=0xffffff, Black=0, Yellow=0xffff00, Orange=0xffa500, Purple=0x800080 };
  CRGB(uint8_t r,uint8_t g,uint8_t b):r(r),g(g),b(b){}
  CRGB(uint32_t c=0):r(c>>16),g(c>>8),b(c){}
  CRGB(CHSV c):CRGB(Adafruit_NeoPixel::ColorHSV(uint16_t(c.h)<<8,c.s,c.v)){}
  CRGB& operator+=(const CRGB& c){ r=qadd8(r,c.r); g=qadd8(g,c.g); b=qadd8(b,c.b); return *this; }
  CRGB& operator-=(const CRGB& c){ r=qsub8(r,c.r); g=qsub8(g,c.g); b=qsub8(b,c.b); return *this; }
  CRGB& operator|=(const CRGB& c){ r=max(r,c.r); g=max(g,c.g); b=max(b,c.b); return *this; }
  CRGB& nscale8(uint8_t by){ r=scale8(r,by); g=scale8(g,by); b=scale8(b,by); return *this; }
  CRGB& operator%=(uint8_t by){ return nscale8(by); }
  CRGB& fadeToBlackBy(uint8_t by){ return nscale8(255-by); }
  explicit operator bool() const { return r||g||b; }
};
inline void fill_solid(CRGB* p,int n,CRGB c){ for(int i=0;i<n;i++) p[i]=c; }
inline void fill_rainbow(CRGB* p,int n,uint8_t hue,uint8_t delta=5){
  for(int i=0;i<n;i++,hue+=delta) p[i]=CHSV(hue,255,255);
}
inline void nscale8(CRGB* p,uint16_t n,uint8_t by){ for(uint16_t i=0;i<n;i++) p[i].nscale8(by); }
inline void fadeToBlackBy(CRGB* p,uint16_t n,uint8_t by){ nscale8(p,n,255-by); }
class CFastLED {
  CRGB* data=nullptr;
  Adafruit_NeoPixel strip{0,6};
public:
  template<class Chip,uint8_t Pin,EOrder order=GRB>
  CFastLED& addLeds(CRGB* buffer,int n){
    data=buffer;
    strip=Adafruit_NeoPixel(n,Pin,order==GRB ? NEO_GRB : NEO_RGB);
    strip.begin();
    return *this;
  }
  CFastLED& setCorrection(uint32_t){ return *this; }
  void setBrightness(uint8_t b){ strip.setBrightness(b); }
  uint8_t getBrightness() const { return strip.getBrightness(); }
  void show(){
    for(int i=0;i<strip.numPixels();i++) strip.setPixelColor(i,data[i].r,data[i].g,data[i].b);
    strip.show();
  }
  void clear(bool send=false){ fill_solid(data,strip.numPixels(),CRGB::Black); if(send) show(); }
  void delay(unsigned long ms){ show(); ::delay(ms); }
};
static CFastLED FastLED;
