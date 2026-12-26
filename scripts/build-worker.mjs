import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { unoFiles, pack } from './arduino-assets.mjs';
import { compile } from '../compiler/compiler.js';

const files = await unoFiles();
const rom = await compile('void setup() {}\nvoid loop() {}\n', files);
if (!rom.byteLength) throw new Error('Empty test firmware');
const bundle = pack(files);
const name = 'uno-' + createHash('sha256').update(bundle).digest('hex').slice(0, 12) + '.bin';
const outdir = 'dist/browser';
await mkdir(outdir, { recursive: true });
await build({
  entryPoints: ['compiler/compiler.worker.js'], outdir, format: 'esm',
  bundle: true, minify: true, target: 'es2022', external: ['module'],
  define: { UNO_ASSET: JSON.stringify(name) }
});
await writeFile(outdir + '/' + name, bundle);
console.log(name, bundle.length, 'bytes');