import fs from 'node:fs';
const file = process.argv[2];
if (!file) { console.log('Usage: node schema-summary.mjs <path-to-json>'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
console.log('File size KB:', Math.round(fs.statSync(file).size / 1024));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function show(value, name, depth) {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) {
    console.log(`${pad}${name}: array(${value.length})`);
    if (value.length > 0 && depth < 7) show(value[0], '[0]', depth + 1);
    return;
  }
  if (isObj(value)) {
    const keys = Object.keys(value);
    console.log(`${pad}${name}: object(${keys.length} keys)`);
    if (depth >= 7) return;
    const allObjects = keys.length >= 4 && keys.every((key) => isObj(value[key]));
    if (allObjects) {
      console.log(`${pad}  keys: ${keys.slice(0, 20).join(', ')}${keys.length > 20 ? ', ...' : ''}`);
      show(value[keys[0]], `${keys[0]} (shape shared by the others)`, depth + 1);
      return;
    }
    for (const key of keys.slice(0, 30)) show(value[key], key, depth + 1);
    return;
  }
  const text = typeof value === 'string' ? JSON.stringify(value.slice(0, 40)) : String(value);
  console.log(`${pad}${name}: ${value === null ? 'null' : typeof value} = ${text}`);
}
show(data, 'root', 0);
