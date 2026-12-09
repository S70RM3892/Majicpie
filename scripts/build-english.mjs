// Kioxia の単語データ（builtin.json）から、英単語版の牌データを作る。
//   node scripts/build-english.mjs <Kioxia の src/data/builtin.json へのパス>
// 概念ラベル（sense.core）を共有する語を 1 つの「組」にする。4 語以上ある組だけ使う。
// 加えて、概念ラベルの無い「京大」タグの語を scripts/kyodai-groups.json の組（id は「京:」+ 名前）にする。
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/build-english.mjs <path to Kioxia builtin.json>');
  process.exit(1);
}
const { words } = JSON.parse(readFileSync(src, 'utf8'));
/** @type {Record<string, string[]>} 組の名前 → 見出し語 */
const kyodaiGroups = JSON.parse(readFileSync(new URL('./kyodai-groups.json', import.meta.url), 'utf8'));

const POS = { noun: '名', verb: '動', adjective: '形', adverb: '副', phrase: '句', preposition: '前', conjunction: '接', other: '他' };
const MAX_MEMBERS = 8;
const MAX_FACE = 18;
const KYODAI = '京:';

/** @type {Map<string, Map<string, object>>} ラベル → 見出し語 → 牌 */
const groups = new Map();
for (const w of words) {
  if (w.headword.length > MAX_FACE) continue;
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

// 京大の組: 牌は最初の sense の意味を答えにする
const byHeadword = new Map(words.map((w) => [w.headword, w]));
const kyodaiIds = new Set();
for (const [name, heads] of Object.entries(kyodaiGroups)) {
  const id = KYODAI + name;
  const g = new Map();
  for (const h of heads) {
    const w = byHeadword.get(h);
    if (!w) throw new Error(`kyodai-groups.json: unknown headword "${h}" in ${name}`);
    if (w.headword.length > MAX_FACE || g.has(h)) continue;
    const s = w.senses[0];
    g.set(h, { face: h, kind: POS[s.pos ?? w.pos] ?? '他', answer: s.meaning, lv: w.level, k: 1 });
  }
  if (g.size < 4) throw new Error(`kyodai-groups.json: ${name} has only ${g.size} usable words`);
  groups.set(id, g);
  kyodaiIds.add(id);
  families.push({ id, label: name, members: [...g.values()].slice(0, MAX_MEMBERS) });
}

// 同じ局に並べない組: 見出し語を共有する組、ラベルの漢字を共有する組（意味が近く、どちらの組か判別できない）
// 京大の組は名前の漢字だけで結ぶ（既存の組どうしの結び方は変えない）
const isHan = (ch) => /\p{Script=Han}/u.test(ch);
const byFace = new Map();
const byChar = new Map();
const push = (m, k, v) => (m.has(k) ? m.get(k).add(v) : m.set(k, new Set([v])));
for (const [label, g] of groups) for (const face of g.keys()) push(byFace, face, label);
for (const f of families) for (const ch of f.label) if (!kyodaiIds.has(f.id) || isHan(ch)) push(byChar, ch, f.id);
const ids = new Set(families.map((f) => f.id));
for (const f of families) {
  const rel = new Set();
  for (const face of groups.get(f.id).keys()) for (const x of byFace.get(face)) rel.add(x);
  for (const ch of f.label) {
    for (const x of byChar.get(ch) ?? []) {
      if (kyodaiIds.has(x) && !isHan(ch)) continue;
      rel.add(x);
    }
  }
  rel.delete(f.id);
  f.related = [...rel].filter((x) => ids.has(x)).sort();
}
families.sort((a, b) => a.id.localeCompare(b.id, 'ja'));

const out = new URL('../src/data/english.json', import.meta.url);
writeFileSync(out, JSON.stringify({ families }));
const n = families.reduce((a, f) => a + f.members.length, 0);
const kyo = families.filter((f) => kyodaiIds.has(f.id));
const kyoTiles = kyo.reduce((a, f) => a + f.members.length, 0);
console.log(`families=${families.length} tiles=${n} kyodai-families=${kyo.length} kyodai-tiles=${kyoTiles}`);
