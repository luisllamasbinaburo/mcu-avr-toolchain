// The Arduino IDE declares every function before the first one, so a sketch can
// call helpers written further down. Do the same without moving any line number.

// Blank out everything that is not code, keeping each character's position.
function mask(source) {
  const blank = text => text.replace(/[^\n]/g, ' ');
  return source
    .replace(/\/\/(?:\\\n|[^\n])*|\/\*[\s\S]*?(?:\*\/|$)|R"([^\s()\\]{0,16})\([\s\S]*?\)\1"|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/g, blank)
    .replace(/^[ \t]*#(?:\\\n|[^\n])*/gm, blank);
}

const FUNCTION = /^((?:[A-Za-z_]\w*(?:\s*::\s*[A-Za-z_]\w*)*(?:\s*<[^;{}()]*>)?[\s*&]+)+)([A-Za-z_]\w*)\s*\(([^{};]*)\)$/;
const NOT_TYPES = /\b(?:return|else|new|delete|typedef|using|struct|class|enum|union|namespace|template|operator|extern|constexpr|do|case|goto)\b/;

function withoutDefaults(parameters) {
  let depth = 0, skipping = false, result = '';
  for (const char of parameters) {
    if ('([{<'.includes(char)) depth++;
    if (')]}>'.includes(char)) depth--;
    if (char === ',' && depth === 0) skipping = false;
    if (char === '=' && depth === 0) skipping = true;
    if (!skipping) result += char;
  }
  return result;
}

export function addPrototypes(source) {
  const code = mask(source);
  const functions = [];
  const types = [];
  let depth = 0, start = 0;
  for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (char === '{') {
      if (depth++ === 0) {
        const raw = code.slice(start, i);
        const head = raw.trim();
        const at = start + raw.length - raw.trimStart().length;
        const match = FUNCTION.exec(head);
        if (match && !NOT_TYPES.test(match[1])) {
          functions.push({ at, name: match[2], type: match[1], parameters: match[3] });
        }
        const type = /\b(?:struct|class|enum(?:\s+class)?|union)\s+([A-Za-z_]\w*)/.exec(head);
        if (type && !match) types.push({ at, name: type[1] });
      }
    } else if (char === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) start = i + 1;
    } else if (char === ';' && depth === 0) {
      const statement = code.slice(start, i);
      const alias = /\btypedef\b[\s\S]*?([A-Za-z_]\w*)\s*(?:\)\s*\([^)]*\)|\[[^\]]*\])?\s*$/.exec(statement) ??
        /\busing\s+([A-Za-z_]\w*)\s*=/.exec(statement);
      if (alias) types.push({ at: start, name: alias[1] });
      start = i + 1;
    }
  }
  if (!functions.length) return source;

  const insertion = functions[0].at;
  const lineAt = index => source.slice(0, index).split('\n').length;
  // `typedef struct { } Name;` closes after its body. The name is the last word.
  for (const match of code.matchAll(/\}\s*([A-Za-z_]\w*)\s*;/g)) types.push({ at: match.index, name: match[1] });
  const later = new Set(types.filter(type => type.at > insertion).map(type => type.name));
  let result = source.slice(0, insertion) + '\n';
  for (const { at, name, type, parameters } of functions) {
    if (name === 'setup' || name === 'loop') continue;
    const signature = type + name + '(' + withoutDefaults(parameters) + ')';
    // A type declared further down is still unknown here.
    if (signature.match(/[A-Za-z_]\w*/g).some(word => later.has(word))) continue;
    result += '#line ' + lineAt(at) + ' "sketch.ino"\n' + signature.replace(/\s+/g, ' ') + ';\n';
  }
  const column = insertion - (source.lastIndexOf('\n', insertion - 1) + 1);
  return result + '#line ' + lineAt(insertion) + ' "sketch.ino"\n' + ' '.repeat(column) + source.slice(insertion);
}
