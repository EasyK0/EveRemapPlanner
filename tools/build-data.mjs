// Rebuilds the game data in remap-planner.html (SKILLS, TYPES and FITD) from sde.dat of the npm
// package @eveshipfit/sde:
//   npm pack @eveshipfit/sde
//   tar -xzf eveshipfit-sde-*.tgz package/dist/sde.dat
//   node tools/build-data.mjs package/dist/sde.dat
// STARTER, the skills a new character has, is not part of that file and stays as it is.
import fs from 'node:fs';

const PAGE = new URL('../remap-planner.html', import.meta.url);

// ---- Reading sde.dat, a FlatBuffers file. The field numbers are the order in specs/eve.fbs of the package. ----
const buf = fs.readFileSync(process.argv[2]);
if (buf.toString('latin1', 4, 8) !== 'ESF1') throw new Error('Not an sde.dat file');

// Position of field n of the table at t, or 0 when the file leaves it out.
const at = (t, n) => {
  const v = t - buf.readInt32LE(t), o = 4 + 2 * n < buf.readUInt16LE(v) ? buf.readUInt16LE(v + 4 + 2 * n) : 0;
  return o && t + o;
};
const int = (t, n) => { const p = at(t, n); return p ? buf.readInt32LE(p) : 0; };
const float = (t, n) => { const p = at(t, n); return p ? buf.readFloatLE(p) : 0; };
const bool = (t, n) => { const p = at(t, n); return p !== 0 && buf[p] !== 0; };
const jump = p => p + buf.readUInt32LE(p);
const str = (t, n) => { const p = jump(at(t, n)); return buf.toString('utf8', p + 4, p + 4 + buf.readUInt32LE(p)); };
const list = (t, n, size, read) => {
  if (!at(t, n)) return [];
  const p = jump(at(t, n));
  return Array.from({ length: buf.readUInt32LE(p) }, (_, i) => read(p + 4 + i * size));
};
const tables = (n, read) => new Map(list(buf.readUInt32LE(0), n, 4, jump).map(t => [int(t, 0), read(t)]));

// The file holds 32-bit floats: the shortest number that gives the same float, 0.1 and not 0.10000000149.
const short = x => { for (let d = 1; d < 10; d++) { const y = +x.toPrecision(d); if (Math.fround(y) === x) return y; } return x; };

const types = tables(1, t => ({
  name: str(t, 1), group: int(t, 2), cat: int(t, 3), published: bool(t, 4), meta: int(t, 7),
  attrs: new Map(list(t, 13, 8, p => [buf.readInt32LE(p), short(buf.readFloatLE(p + 4))])),
  effects: list(t, 14, 8, p => buf.readInt32LE(p)),
}));
const groups = tables(2, t => str(t, 1));
const attributes = tables(4, t => [short(float(t, 3)), bool(t, 5) ? 1 : 0]);
// A modifier: [domain, function, operation, changed attribute, attribute with the value, group, skill]
const effects = tables(5, t => list(t, 19, 20, p =>
  [buf.readInt8(p), buf.readInt8(p + 1), buf.readInt8(p + 2), ...[4, 8, 12, 16].map(o => buf.readInt32LE(p + o))]));

// ---- SKILLS: [id, name, group, training multiplier, primary, secondary, required skills] ----
const ATTR = { 164: 'C', 165: 'I', 166: 'M', 167: 'P', 168: 'W' };
const REQUIRED = [[182, 277], [183, 278], [184, 279], [1285, 1286], [1289, 1287], [1290, 1288]]; // skill, level
const required = t => REQUIRED.filter(([s]) => t.attrs.get(s)).map(([s, l]) => [t.attrs.get(s), t.attrs.get(l)]);
const inUse = [...types].filter(([, t]) => t.published);
const skills = inUse.filter(([, t]) => t.cat === 16)
  .map(([id, t]) => [id, t.name, groups.get(t.group), t.attrs.get(275), ATTR[t.attrs.get(180)], ATTR[t.attrs.get(181)], required(t)])
  .sort((a, b) => (a[1] < b[1] ? -1 : 1));

// ---- FITD: what changes the CPU and powergrid of a fit. A: attributes, E: effects, S: skills. ----
const FITTED = [6, 7, 20, 32]; // ships, modules, implants, subsystems
const SKILL_LEVEL = 280; // set by the engine
// Starts from the CPU and powergrid a ship has (48, 11) and a module needs (50, 30), then adds what changes those.
const wanted = new Set([48, 11, 50, 30]);
const counts = ([dom, func, op, attr]) => wanted.has(attr) && attr !== SKILL_LEVEL && op >= -1 && op <= 7 &&
  (func === 0 ? dom <= 1 : func <= 3 && (dom === 1 || dom === 2));
for (let size = 0; size !== wanted.size;) {
  size = wanted.size;
  for (const mods of effects.values()) for (const m of mods) if (counts(m)) wanted.add(m[4]);
}
const used = new Set(inUse.filter(([, t]) => t.cat === 16 || FITTED.includes(t.cat)).flatMap(([, t]) => t.effects));
const E = {}, A = {}, S = {};
for (const [id, mods] of effects) if (used.has(id) && mods.some(counts)) E[id] = mods.filter(counts);
const named = new Set([48, 11, 50, 30, ...Object.values(E).flat().flatMap(m => [m[3], m[4]])]);
for (const [id, a] of attributes) if (named.has(id)) A[id] = a;
const fitting = t => [Object.fromEntries([...t.attrs].filter(([a]) => a in A && a !== SKILL_LEVEL)), t.effects.filter(e => e in E)];
for (const [id, t] of inUse) if (t.cat === 16 && fitting(t)[1].length) S[id] = fitting(t);

// ---- TYPES: [name, category, group, metaGroup, required skills, fitting data] ----
const items = inUse.filter(([, t]) => [6, 7, 8, 18, 20, 32, 87].includes(t.cat)).map(([, t]) => {
  const row = [t.name, t.cat, groups.get(t.group), t.meta, required(t)], [attrs, effs] = fitting(t);
  if (FITTED.includes(t.cat) && (Object.keys(attrs).length || effs.length)) row.push([t.group, attrs, effs]);
  return row;
});

let page = fs.readFileSync(PAGE, 'utf8');
for (const [name, data] of Object.entries({ SKILLS: skills, TYPES: items, FITD: { A, E, S } })) {
  const line = new RegExp(`^const ${name} = .*;`, 'm');
  if (!line.test(page)) throw new Error(`No line with ${name} in the page`);
  // The page is plain ASCII.
  const json = JSON.stringify(data).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  page = page.replace(line, () => `const ${name} = ${json};`);
}
fs.writeFileSync(PAGE, page);
console.log(`Game build ${int(buf.readUInt32LE(0), 0)}: ${skills.length} skills, ${items.length} item types`);
