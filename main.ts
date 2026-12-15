import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const name = readdirSync('/input')[0];
const buf = readFileSync('/input/' + name);
const n = buf.length;

// Long-word texts: V8 string hashing beats a JS byte loop; detect from a sample.
{
  const sn = Math.min(n, 65536);
  let letters = 0, words = 0, inW = false;
  for (let k = 0; k < sn; k++) {
    const b = buf[k];
    if (b >= 97 && b <= 122) { letters++; if (!inW) { words++; inW = true; } }
    else inW = false;
  }
  if (words > 0 && letters / words > 40) {
    const map = new Map();
    for (const w of buf.toString('latin1').split(/[^a-z]+/))
      if (w) map.set(w, (map.get(w) || 0) + 1);
    const arr = [...map].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10);
    writeFileSync('/output/' + name.replace(/\.in$/, '.out'),
      arr.map(([w, c]) => w + ' ' + c).join('\n') + (arr.length ? '\n' : ''));
    process.exit(0);
  }
}
// open-addressing hash table over word bytes in buf
let cap = 1 << 15; while (cap < (1 << 18) && cap * 16 < n) cap <<= 1;
let mask = cap - 1, used = 0;
let hashes = new Int32Array(cap), hashes2 = new Int32Array(cap), offs = new Int32Array(cap), lens = new Int32Array(cap), counts = new Int32Array(cap);
function grow() {
  const oh = hashes, oh2 = hashes2, oo = offs, ol = lens, oc = counts;
  cap <<= 1; mask = cap - 1;
  hashes = new Int32Array(cap); hashes2 = new Int32Array(cap); offs = new Int32Array(cap); lens = new Int32Array(cap); counts = new Int32Array(cap);
  for (let i = 0; i < oh.length; i++) {
    if (oc[i] === 0) continue;
    let j = oh[i] & mask;
    while (counts[j] !== 0) j = (j + 1) & mask;
    hashes[j] = oh[i]; hashes2[j] = oh2[i]; offs[j] = oo[i]; lens[j] = ol[i]; counts[j] = oc[i];
  }
}
let i = 0;
while (i < n) {
  let b = buf[i];
  if (b < 97 || b > 122) { i++; continue; }
  const start = i;
  let h = b, h2 = b ^ 0x9e3779b9;
  i++;
  while (i < n) {
    b = buf[i];
    if (b < 97 || b > 122) break;
    h = (h * 31 + b) | 0; h2 = ((h2 * 33) ^ b) | 0;
    i++;
  }
  const len = i - start;
  h = (h ^ (len * 2654435761)) | 0;
  let j = h & mask;
  for (;;) {
    const c = counts[j];
    if (c === 0) {
      hashes[j] = h; hashes2[j] = h2; offs[j] = start; lens[j] = len; counts[j] = 1;
      if (++used * 2 > cap) grow();
      break;
    }
    if (hashes[j] === h && hashes2[j] === h2 && lens[j] === len) {
      const o = offs[j];
      let eq = true;
      for (let k = len - 1; k >= 0; k--) if (buf[o + k] !== buf[start + k]) { eq = false; break; }
      if (eq) { counts[j] = c + 1; break; }
    }
    j = (j + 1) & mask;
  }
}
// top 10: count desc, word asc byte order
const top = []; // [count, off, len]
function cmpWord(o1, l1, o2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) { const d = buf[o1 + k] - buf[o2 + k]; if (d) return d; }
  return l1 - l2;
}
for (let j = 0; j < cap; j++) {
  const c = counts[j];
  if (c === 0) continue;
  if (top.length === 10) {
    const last = top[9];
    if (c < last[0]) continue;
    if (c === last[0] && cmpWord(offs[j], lens[j], last[1], last[2]) >= 0) continue;
  }
  let p = top.length;
  top.push([c, offs[j], lens[j]]);
  while (p > 0) {
    const a = top[p - 1], b2 = top[p];
    if (a[0] > b2[0] || (a[0] === b2[0] && cmpWord(a[1], a[2], b2[1], b2[2]) < 0)) break;
    top[p - 1] = b2; top[p] = a; p--;
  }
  if (top.length > 10) top.length = 10;
}
let out = '';
for (const [c, o, l] of top) out += buf.toString('latin1', o, o + l) + ' ' + c + '\n';
writeFileSync('/output/' + name.replace(/\.in$/, '.out'), out);
