# MCU AVR Toolchain

Compilador para Arduino Uno (ATmega328P) que funciona en un Web Worker. Usa GCC 7.3.0 con parches de Arduino, Binutils 2.42 y Emscripten 4.0.10. El compilador procesa el sketch en el navegador.

[Descargar las fuentes completas de la versión 1.0.0](https://github.com/luisllamasbinaburo/mcu-avr-toolchain/releases/download/v1.0.0/avr-sources.tar) · [Avisos de terceros](NOTICE.md)

El archivo de GitHub Releases incluye las dependencias fuente. El ZIP automático de GitHub solo contiene este repositorio.

## Construcción

Probado en Ubuntu 20.04 x86-64 sobre WSL2. Usa un sistema de archivos Linux, en una ruta sin espacios, con Bash, Python 3, Git, wget, tar, xz, bzip2, unzip, patch, GCC/G++, make, m4, flex, bison, texinfo, Node 22+ y npm. Desde la raíz en un árbol limpio, con acceso a Internet, ejecuta

```sh
bash scripts/fetch.sh
bash scripts/build-assets.sh
JOBS=2 bash scripts/build-tools.sh hostlibs gcc binutils install
bash scripts/sources.sh
npm ci
npm run build
(cd dist && sha256sum -c SHA256SUMS)
```

El último paso de npm prueba un sketch mínimo. Sirve juntos `dist/browser/compiler.worker.js` y su `uno-*.bin` por HTTP. En una página del mismo directorio puedes probarlo con este ejemplo.

```js
const worker = new Worker('./compiler.worker.js', { type: 'module' })
worker.onmessage = ({ data }) => console.log(data)
worker.postMessage({ source: 'void setup(){} void loop(){}', debug: false })
```

El Worker indica que está listo y después devuelve el firmware en `rom` o un diagnóstico en `error`.

## Reconstrucción desde el archivo de fuentes

Extrae `avr-sources.tar` en una carpeta vacía. Desde ella puedes reutilizar los archivos incluidos antes de ejecutar la receta.

```sh
mkdir -p work/src
while read -r hash file url; do
  if test -f "$file"; then cp "$file" work/src/; fi
done < sources.txt
```

La receta descarga el compilador nativo de Arduino, el SDK de Emscripten y los archivos originales del core y de GFX. El tar contiene los subconjuntos de código utilizados de estos dos proyectos, sin otros firmwares ni tipografías ajenas al paquete. Las herramientas de construcción externas y algunos paquetes de npm requieren Internet. Las versiones y los hashes de las entradas están en `sources.txt` y `package-lock.json`. Emscripten 4.0.10 usa emsdk 62a853cd3b3134398ce85cde8bb5cbb2ef0194cb.

Para modificar una biblioteca, edita su código en `work/src/core`, `work/src/libraries` o `compiler/libraries` después de fetch.sh y antes de construir. Vuelve a compilar el sketch con el Worker resultante para enlazarlo con la biblioteca modificada. Los ejemplos del simulador incluyen el código editable en el editor.

La versión nativa de Arduino aporta cabeceras, el script de enlace, el objeto de arranque y libgcc, libc y libm. El tar incluye GCC, AVR-LibC 2.0.0, las cabeceras AVR y las recetas de Arduino con sus parches en `arduino-toolchain.tar.gz` (etiqueta 7.3.0-atmel3.6.1-arduino7). Consulta gcc.build.bash y avr-libc.build.bash dentro del archivo.

## Verificación y licencias

Los hashes publicados identifican los ficheros de la versión. Las rutas que el compilador incorpora a los diagnósticos pueden cambiar los bytes de WASM y del JS generado. La versión de Node puede cambiar la compresión gzip. En dos construcciones en rutas distintas coincidieron los 204 archivos del entorno Arduino y los firmwares de prueba de Serial, Servo y Wire.

El código propio se ofrece bajo [GPL-3.0-or-later](LICENSE), sin garantía. Cada componente de terceros conserva su licencia y excepciones. Consulta [NOTICE.md](NOTICE.md), [las bibliotecas](compiler/libraries/NOTICE.txt), los avisos de cada fichero y NOTICES.txt en la versión publicada. La receta se refiere exclusivamente a los binarios construidos desde estas fuentes.
