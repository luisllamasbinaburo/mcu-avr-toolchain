// Reads the parts of an ELF file with DWARF 2-4 that the debugger needs: which
// instruction starts each line of the sketch, and where its variables live.
const decoder = new TextDecoder();

class Reader {
  constructor(bytes, offset = 0) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    this.offset = offset;
  }
  u8() { return this.bytes[this.offset++]; }
  i8() { return this.view.getInt8(this.offset++); }
  u16() { this.offset += 2; return this.view.getUint16(this.offset - 2, true); }
  u32() { this.offset += 4; return this.view.getUint32(this.offset - 4, true); }
  block(length) { this.offset += length; return this.bytes.subarray(this.offset - length, this.offset); }
  uleb() {
    let value = 0, shift = 0, byte;
    do { byte = this.u8(); value += (byte & 127) * 2 ** shift; shift += 7; } while (byte & 128);
    return value;
  }
  sleb() {
    let value = 0, shift = 0, byte;
    do { byte = this.u8(); value += (byte & 127) * 2 ** shift; shift += 7; } while (byte & 128);
    return byte & 64 ? value - 2 ** shift : value;
  }
  text() {
    const end = this.bytes.indexOf(0, this.offset);
    const value = decoder.decode(this.bytes.subarray(this.offset, end));
    this.offset = end + 1;
    return value;
  }
}

function sections(elf) {
  const file = new Reader(elf, 32);
  const table = file.u32();
  file.offset = 46;
  const size = file.u16(), count = file.u16(), names = file.u16();
  const headers = Array.from({ length: count }, (_, i) => {
    file.offset = table + i * size;
    const name = file.u32();
    file.offset += 12;
    return { name, start: file.u32(), length: file.u32() };
  });
  return Object.fromEntries(headers.map(({ name, start, length }) =>
    [new Reader(elf, headers[names].start + name).text(), elf.subarray(start, start + length)]));
}

// Attribute numbers of DWARF used below.
const NAME = 0x03, BYTE_SIZE = 0x0b, LOW = 0x11, HIGH = 0x12, STATEMENTS = 0x10, UPPER = 0x2f, ORIGIN = 0x31,
  ARTIFICIAL = 0x34, CONST_VALUE = 0x1c, MEMBER = 0x38, FILE = 0x3a, LINE = 0x3b, ENCODING = 0x3e, DECLARATION = 0x3c,
  LOCATION = 0x02, SPECIFICATION = 0x47, TYPE = 0x49;

function readForm(form, reader, unit, strings) {
  switch (form) {
    case 0x01: return reader.u32(); // addr
    case 0x03: return reader.block(reader.u16());
    case 0x04: return reader.block(reader.u32());
    case 0x05: return reader.u16();
    case 0x06: case 0x17: return reader.u32(); // data4, sec_offset
    case 0x07: case 0x20: return reader.block(8);
    case 0x08: return reader.text();
    case 0x09: case 0x18: return reader.block(reader.uleb()); // block, exprloc
    case 0x0a: return reader.block(reader.u8());
    case 0x0b: case 0x0c: return reader.u8();
    case 0x0d: return reader.sleb();
    case 0x0e: return new Reader(strings, reader.u32()).text();
    case 0x0f: return reader.uleb();
    case 0x10: return reader.u32();
    case 0x11: return unit + reader.u8();
    case 0x12: return unit + reader.u16();
    case 0x13: return unit + reader.u32();
    case 0x19: return true;
    default: throw new Error('DWARF form ' + form);
  }
}

function abbreviations(bytes, offset) {
  const reader = new Reader(bytes, offset), result = new Map();
  for (let code; (code = reader.uleb());) {
    const tag = reader.uleb(), children = !!reader.u8(), attributes = [];
    for (;;) {
      const name = reader.uleb(), form = reader.uleb();
      if (!name && !form) break;
      attributes.push([name, form]);
    }
    result.set(code, { tag, children, attributes });
  }
  return result;
}

function units(section) {
  const info = section['.debug_info'], result = [];
  const reader = new Reader(info);
  while (reader.offset < info.length) {
    const start = reader.offset, end = reader.u32() + reader.offset;
    reader.u16();
    const shapes = abbreviations(section['.debug_abbrev'], reader.u32());
    reader.u8();
    const entries = new Map(), root = { children: [] };
    const parents = [root];
    while (reader.offset < end) {
      const at = reader.offset, code = reader.uleb();
      if (!code) { if (parents.length > 1) parents.pop(); continue; }
      const { tag, children, attributes } = shapes.get(code);
      const entry = { tag, children: [] };
      for (const [name, form] of attributes) entry[name] = readForm(form, reader, start, section['.debug_str']);
      // DWARF 4 stores the end of a function as a length.
      entry.end = attributes.some(([name, form]) => name === HIGH && form === 1) ? entry[HIGH] : entry[LOW] + entry[HIGH];
      entries.set(at, entry);
      parents.at(-1).children.push(entry);
      if (children) parents.push(entry);
    }
    reader.offset = end;
    result.push({ entries, root: root.children[0] });
  }
  return result;
}

function lineProgram(bytes, offset) {
  const reader = new Reader(bytes, offset);
  const end = reader.u32() + reader.offset, version = reader.u16();
  const program = reader.u32() + reader.offset;
  const step = reader.u8();
  if (version >= 4) reader.u8();
  const initial = !!reader.u8(), base = reader.i8(), range = reader.u8(), special = reader.u8();
  const lengths = Array.from({ length: special - 1 }, () => reader.u8());
  while (reader.bytes[reader.offset]) reader.text();
  reader.offset++;
  const files = [null];
  while (reader.bytes[reader.offset]) { files.push(reader.text()); reader.uleb(); reader.uleb(); reader.uleb(); }
  reader.offset = program;
  const rows = [];
  let state;
  const reset = () => { state = { address: 0, file: 1, line: 1, statement: initial }; };
  const emit = () => { if (state.statement) rows.push({ address: state.address, file: state.file, line: state.line }); };
  reset();
  while (reader.offset < end) {
    const code = reader.u8();
    if (code >= special) {
      state.address += Math.floor((code - special) / range) * step;
      state.line += base + (code - special) % range;
      emit();
    } else if (code === 0) {
      const next = reader.uleb() + reader.offset, extended = reader.u8();
      if (extended === 1) reset();
      if (extended === 2) state.address = reader.u32();
      reader.offset = next;
    } else if (code === 1) emit();
    else if (code === 2) state.address += reader.uleb() * step;
    else if (code === 3) state.line += reader.sleb();
    else if (code === 4) state.file = reader.uleb();
    else if (code === 6) state.statement = !state.statement;
    else if (code === 8) state.address += Math.floor((255 - special) / range) * step;
    else if (code === 9) state.address += reader.u16();
    else for (let i = 0; i < lengths[code - 1]; i++) reader.uleb();
  }
  return { files, rows };
}

// Describes how to read a value. Plain objects, so they can cross to a worker.
function describeType(entries, offset, depth = 0) {
  const entry = entries.get(offset);
  if (!entry || depth > 8) return null;
  const inner = () => describeType(entries, entry[TYPE], depth + 1);
  switch (entry.tag) {
    case 0x24: return { kind: 'base', name: entry[NAME], size: entry[BYTE_SIZE], encoding: entry[ENCODING] };
    case 0x16: { // typedef
      const type = inner();
      return type && { ...type, name: entry[NAME] };
    }
    case 0x26: case 0x35: return inner(); // const, volatile
    case 0x0f: { // pointer
      const target = inner();
      return { kind: 'pointer', name: (target?.name ?? 'void') + '*', size: 2, text: target?.name === 'char' };
    }
    case 0x10: { // reference
      const target = inner();
      return target && { kind: 'reference', name: target.name + '&', size: 2, target };
    }
    case 0x01: { // array
      const item = inner();
      if (!item) return null;
      return entry.children.filter(child => child.tag === 0x21).reduceRight((type, { [UPPER]: upper }) => {
        const count = typeof upper === 'number' ? upper + 1 : 0;
        return { kind: 'array', name: type.name + '[' + count + ']', size: count * type.size, count, item: type };
      }, item);
    }
    case 0x04: return { // enumeration
      kind: 'enum', name: entry[NAME] ?? 'enum', size: entry[BYTE_SIZE],
      values: entry.children.filter(child => child.tag === 0x28).map(child => [child[CONST_VALUE], child[NAME]]),
    };
    case 0x02: case 0x13: case 0x17: { // class, struct, union
      if (entry[NAME] === 'String') return { kind: 'string', name: 'String', size: 6 };
      return {
        kind: 'struct', name: entry[NAME] ?? 'struct', size: entry[BYTE_SIZE], file: entry[FILE],
        members: entry.children.filter(child => child.tag === 0x0d && typeof child[MEMBER] === 'number')
          .map(child => ({ name: child[NAME], offset: child[MEMBER], type: describeType(entries, child[TYPE], depth + 1) })).filter(member => member.type),
      };
    }
    default: return null;
  }
}

function location(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return null;
  const reader = new Reader(bytes), code = reader.u8();
  let place = null;
  if (code === 3) {
    // Data addresses start at 0x800000. Below 0x100 the linker dropped it.
    const address = reader.u32() - 0x800000;
    if (address >= 0x100 && address < 0x900) place = { address };
  } else if (code === 0x8c) place = { frame: reader.sleb() }; // breg28: relative to Y
  return reader.offset === bytes.length ? place : null;
}

export function readDebugInfo(elf) {
  const section = sections(elf);
  for (const { entries, root } of units(section)) {
    if (root[STATEMENTS] === undefined) continue;
    const { files, rows } = lineProgram(section['.debug_line'], root[STATEMENTS]);
    const file = files.findIndex(name => name?.endsWith('sketch.ino'));
    if (file < 0) continue;

    const variable = entry => {
      const place = location(entry[LOCATION]);
      const type = place && entry[NAME] && !entry[ARTIFICIAL] && describeType(entries, entry[TYPE]);
      // Objects of a library, such as Servo, only have internal details inside.
      if (!type || (type.kind === 'struct' && type.file !== file)) return null;
      return { name: entry[NAME], ...place, type };
    };
    const functions = [], globals = [];
    const nameOf = entry => entry[NAME] ?? nameOf(entries.get(entry[SPECIFICATION] ?? entry[ORIGIN]) ?? { [NAME]: '?' });
    (function walk(list) {
      for (const entry of list) {
        if (entry.tag === 0x2e && entry[LOW]) {
          const name = nameOf(entry);
          if (entry[ARTIFICIAL] || /^(_GLOBAL_|__static_init)/.test(name)) continue;
          const variables = [];
          (function collect(scope, from, to) {
            for (const child of scope.children) {
              if (child.tag === 0x34 || child.tag === 0x05) {
                const item = variable(child);
                if (item) variables.push({ ...item, from: from / 2, to: to / 2 });
              } else if (child.tag === 0x0b) {
                const known = child[LOW] !== undefined && child[HIGH] !== undefined;
                collect(child, known ? child[LOW] : from, known ? child.end : to);
              }
            }
          })(entry, entry[LOW], entry.end);
          functions.push({ name, start: entry[LOW] / 2, end: entry.end / 2, variables });
        } else if (entry.tag === 0x34 && !entry[DECLARATION]) {
          const definition = entry[SPECIFICATION] ? { ...entries.get(entry[SPECIFICATION]), ...entry } : entry;
          if (definition[FILE] !== file) continue;
          const item = variable(definition);
          if (item) globals.push({ ...item, line: definition[LINE] });
        } else if (entry.tag === 0x02 || entry.tag === 0x13 || entry.tag === 0x39) walk(entry.children);
      }
    })(root.children);

    // Each function has a first row before its variables are ready. Stop after it.
    const stops = new Map();
    for (const row of rows) {
      const pc = row.address / 2;
      const owner = functions.find(({ start, end }) => pc >= start && pc < end);
      if (row.file === file && row.line > 0 && owner && pc !== owner.start) stops.set(pc, row.line);
    }
    return { stops: [...stops], functions, globals };
  }
  return null;
}
