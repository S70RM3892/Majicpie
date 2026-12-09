// Kioxia の単語データ（builtin.json）から、英単語版の牌データを作る。
//   node scripts/build-english.mjs <Kioxia の src/data/builtin.json へのパス>
// 概念ラベル（sense.core）を共有する語を 1 つの「組」にする。4 語以上ある組だけ使う。
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/build-english.mjs <path to Kioxia builtin.json>');
  process.exit(1);
}
const { words } = JSON.parse(readFileSync(src, 'utf8'));

const POS = { noun: '名', verb: '動', adjective: '形', adverb: '副', phrase: '句', preposition: '前', conjunction: '接', other: '他' };
const MAX_MEMBERS = 8;

/** @type {Map<string, Map<string, object>>} ラベル → 見出し語 → 牌 */
const groups = new Map();
for (const w of words) {
  if (w.headword.length > 18) continue;
  for (const s of w.senses) {
    for (const label of s.core ?? []) {
      if (!groups.has(label)) groups.set(label, new Map());
      const g = groups.get(label);
      if (g.has(w.headword)) continue;
      const def = { face: w.headword, kind: POS[s.pos ?? w.pos] ?? '他', answer: s.meaning, lv: w.level };
      if ((w.tags ?? []).includes('京大')) def.k = 1;
      g.set(w.headword, def);
    }
  }
}

const families = [];
for (const [label, g] of groups) {
  if (g.size < 4) continue;
  // 京大タグの語を優先して残す
  const members = [...g.values()].sort((a, b) => (b.k ?? 0) - (a.k ?? 0)).slice(0, MAX_MEMBERS);
  families.push({ id: label, label, members });
}

// 同じ局に並べない組: 見出し語を共有する組、ラベルの漢字を共有する組（意味が近く、どちらの組か判別できない）
const byFace = new Map();
const byChar = new Map();
const push = (m, k, v) => (m.has(k) ? m.get(k).add(v) : m.set(k, new Set([v])));
for (const [label, g] of groups) for (const face of g.keys()) push(byFace, face, label);
for (const f of families) for (const ch of f.label) push(byChar, ch, f.id);
const ids = new Set(families.map((f) => f.id));
for (const f of families) {
  const rel = new Set();
  for (const face of groups.get(f.id).keys()) for (const x of byFace.get(face)) rel.add(x);
  for (const ch of f.label) for (const x of byChar.get(ch)) rel.add(x);
  rel.delete(f.id);
  f.related = [...rel].filter((x) => ids.has(x)).sort();
}
families.sort((a, b) => a.id.localeCompare(b.id, 'ja'));

const out = new URL('../src/data/english.json', import.meta.url);
writeFileSync(out, JSON.stringify({ families }));
const n = families.reduce((a, f) => a + f.members.length, 0);
const kyoto = families.filter((f) => f.members.filter((m) => m.k).length >= 4).length;
console.log(`families=${families.length} tiles=${n} kyoto-families=${kyoto}`);
