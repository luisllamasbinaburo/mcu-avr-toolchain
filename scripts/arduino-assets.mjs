import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { libraries } from '../compiler/libraries.js';
import { compileObject, tools } from '../compiler/compiler.js';

const root = new URL('../dist/', import.meta.url);
const read = path => readFile(new URL(path, root));

export async function unoFiles() {
  const manifest = JSON.parse(await read('assets/manifest.json'));
  const paths = {};
  for (const tool of Object.keys(tools)) paths[tool] = 'tools/' + tool + '.wasm';
  for (const header of manifest.headerFiles) {
    if (!/^\/(arduino\/(core|variant)|sysroot)\//.test(header)) continue;
    // avr-libc includes hundreds of register maps for unrelated chips.
    if (header.includes('/avr/io') && !/\/(io|iom328p)\.h$/.test(header)) continue;
    paths[header] = 'assets/fs' + header;
  }
  for (const { source, dir, headers, extra = [], objects } of Object.values(libraries)) {
    if (source) continue;
    for (const header of [...headers, ...extra]) paths[dir + '/' + header] = 'assets/fs' + dir + '/' + header;
    for (const object of objects) paths['/objects/' + object + '.o'] = 'assets/objects/' + object + '.o';
  }
  const core = (manifest.objectGroups?.base ?? manifest.objects).filter(path => path.startsWith('/objects/core_'));
  for (const name of ['/objects/core_abi.o', ...core, ...manifest.libs, '/ldscripts/avr5.xn']) {
    paths[name] = 'assets' + name;
  }
  const files = Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([name, path]) =>
    [name, await read(path)])));
  files['/arduino/core/uno-interrupts.h'] = await readFile(new URL('../compiler/uno-interrupts.h', import.meta.url));
  // Libraries missing from the package are compiled here with the same GCC.
  const local = new URL('../compiler/libraries/', import.meta.url);
  const own = Object.entries(libraries).filter(([, library]) => library.source);
  for (const [name, { dir, headers }] of own) {
    for (const header of headers) files[dir + '/' + header] = await readFile(new URL(name + '/' + header, local));
  }
  for (const [name, library] of own) {
    for (const object of library.objects) {
      const code = await readFile(new URL(name + '/' + object + '.cpp', local), 'utf8');
      files['/objects/' + object + '.o'] = await compileObject(code, files, [library, ...(library.needs ?? []).map(key => libraries[key])]);
    }
  }
  return files;
}

// A single gzipped download. The first line indexes the concatenated files.
export function pack(files) {
  const index = Object.entries(files).map(([name, bytes]) => [name, bytes.length]);
  return gzipSync(Buffer.concat([Buffer.from(JSON.stringify(index) + '\n'), ...Object.values(files)]));
}
