// The same AVR toolchain runs at build time and in an isolated browser worker.
// Use the individual Emscripten factories to mount only the Uno core, without
// the sensor libraries and product-specific defines in the package's builder.
import { addPrototypes } from './prototypes.js';
import { readDebugInfo } from './debug-info.js';
import { libraries, usedLibraries } from './libraries.js';
import gcc from '../dist/tools/cc1plus.mjs';
import assemble from '../dist/tools/avr-as.mjs';
import link from '../dist/tools/avr-ld.mjs';
import objcopy from '../dist/tools/avr-objcopy.mjs';

export const tools = { cc1plus: gcc, 'avr-as': assemble, 'avr-ld': link, 'avr-objcopy': objcopy };

// Compiling the WebAssembly of GCC takes longer than most sketches. Do it once.
const wasmModules = new Map();
function wasmModule(tool, bytes) {
  if (!wasmModules.has(tool)) wasmModules.set(tool, WebAssembly.compile(bytes));
  return wasmModules.get(tool);
}

async function run(tool, files, args, inputs, output) {
  const diagnostics = [];
  const wasm = await wasmModule(tool, files[tool]);
  const module = await tools[tool]({
    noInitialRun: true,
    instantiateWasm(imports, done) {
      const instance = new WebAssembly.Instance(wasm, imports);
      done(instance, wasm);
      return instance.exports;
    },
    printErr: line => { if (diagnostics.length < 60) diagnostics.push(line); },
  });
  for (const [path, data] of Object.entries(inputs)) {
    module.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')) || '/');
    module.FS.writeFile(path, data);
  }
  // Emscripten sets Node's process exit code even for a handled sketch error.
  const host = typeof process !== 'undefined' && process.versions?.node ? process : null;
  const previous = host?.exitCode;
  let status;
  try {
    status = module.callMain(tool === 'avr-objcopy' ? [...args, output] : [...args, '-o', output]);
  } finally {
    if (host) host.exitCode = previous;
  }
  if (status) throw new Error(diagnostics.join('\n') || tool + ' (' + status + ')');
  return module.FS.readFile(output);
}

const LIBRARY_DIRS = Object.values(libraries).map(library => library.dir + '/');

// Turns one C++ file into an object. The build also uses it for the libraries.
export async function compileObject(code, files, used = [], options = ['-Os']) {
  const directories = used.map(library => library.dir);
  const headers = {};
  for (const [name, data] of Object.entries(files)) {
    if (!name.startsWith('/') || /^\/(objects|libs|ldscripts)\//.test(name)) continue;
    // Mount only the libraries in use: a missing include must still fail.
    const library = LIBRARY_DIRS.find(dir => name.startsWith(dir));
    if (!library || directories.some(dir => library === dir + '/')) headers[name] = data;
  }
  // Same language flags as the Arduino IDE for this core.
  const assembly = await run('cc1plus', files, [
    '-quiet', '-mmcu=avr5', '-mn-flash=1', '-mno-skip-bug',
    '-D__AVR_ATmega328P__', '-D__AVR_DEVICE_NAME__=atmega328p',
    '-DF_CPU=16000000L', '-DARDUINO=10819', '-DARDUINO_AVR_UNO', '-DARDUINO_ARCH_AVR',
    '-isystem', '/sysroot/gcc/include', '-isystem', '/sysroot/avr/include',
    '-I/arduino/core', '-I/arduino/variant', ...directories.map(dir => '-I' + dir),
    '-std=gnu++11', '-fpermissive', '-fno-rtti', '-fno-exceptions', '-fno-threadsafe-statics',
    '-ffunction-sections', '-fdata-sections', ...options, '-fmax-errors=6', '/sketch.cpp',
  ], { ...headers, '/sketch.cpp': code }, '/sketch.s');
  return run('avr-as', files, ['-mmcu=atmega328p', '/sketch.s'], { '/sketch.s': assembly }, '/sketch.o');
}

async function buildElf(source, files, options) {
  const used = usedLibraries(source);
  const wanted = new Set(used.flatMap(library => library.objects).map(name => '/objects/' + name + '.o'));
  const linkerFiles = {}, core = [];
  for (const [name, data] of Object.entries(files)) {
    if (!/^\/(objects|libs|ldscripts)\//.test(name)) continue;
    if (name.startsWith('/objects/')) {
      if (!name.startsWith('/objects/core_') && !wanted.has(name)) continue;
      core.push(name);
    }
    linkerFiles[name] = data;
  }

  const interrupts = /\b(?:attach|detach)Interrupt\s*\(/.test(source) ? '#include <uno-interrupts.h>\n' : '';
  const object = await compileObject(
    '#include <Arduino.h>\n' + interrupts + '#line 1 "sketch.ino"\n' + addPrototypes(source) + '\n', files, used, options);
  // ATmega328P SRAM starts after the extended I/O registers.
  return run('avr-ld', files, [
    '-m', 'avr5', '-Tdata=0x800100', '--gc-sections',
    '--defsym=__DATA_REGION_ORIGIN__=0x800100', '--defsym=__DATA_REGION_LENGTH__=2048',
    '--defsym=__TEXT_REGION_LENGTH__=32256', '-T', '/ldscripts/avr5.xn', '/libs/crtatmega328p.o',
    '/sketch.o', ...core, '-L/libs', '-lm', '-lc', '-lgcc',
  ], { ...linkerFiles, '/sketch.o': object }, '/sketch.elf');
}

async function extractRom(elf, files) {
  const rom = await run('avr-objcopy', files, ['-O', 'binary', '-R', '.eeprom', '/sketch.elf'],
    { '/sketch.elf': elf }, '/sketch.bin');
  if (!rom.length || rom.length > 32256) throw new Error('Flash: ' + rom.length + ' / 32256 B');
  return rom;
}

export async function compile(source, files) {
  return extractRom(await buildElf(source, files), files);
}

// Without optimization every line keeps its own code and every variable its
// place in RAM. With one data section the linker also keeps unused globals.
// Sketches that do not fit, or that need it, get -Og.
export async function compileDebug(source, files) {
  let first;
  for (const level of ['-O0', '-Og']) {
    try {
      const elf = await buildElf(source, files, [level, '-g', '-gdwarf-4', '-w', '-fno-data-sections']);
      return { rom: await extractRom(elf, files), debug: readDebugInfo(elf) };
    } catch (error) { first ??= error; }
  }
  throw first;
}
