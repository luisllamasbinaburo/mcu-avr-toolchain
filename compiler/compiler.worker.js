import { compile, compileDebug } from './compiler.js';

async function loadFiles() {
  const response = await fetch(new URL(UNO_ASSET, import.meta.url), { cache: 'force-cache' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let offset = bytes.indexOf(10) + 1;
  const index = JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset)));
  const files = {};
  for (const [name, length] of index) {
    files[name] = bytes.subarray(offset, offset + length);
    offset += length;
  }
  if (offset !== bytes.length) throw new Error('Incomplete AVR package');
  return files;
}

// The page keeps this worker alive, so later runs skip the download.
let loading;
self.onmessage = async ({ data }) => {
  try {
    loading ??= loadFiles().catch(error => { loading = null; throw error; });
    const files = await loading;
    postMessage({ ready: true });
    const result = data.debug ? await compileDebug(data.source, files) : { rom: await compile(data.source, files) };
    postMessage(result, [result.rom.buffer]);
  } catch (error) {
    postMessage({ error: error.message || String(error) });
  }
};
