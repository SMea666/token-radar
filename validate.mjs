// Self-check for a token-radar output directory: the gate's shape, verified locally.
// Usage: node validate.mjs <output-dir> <snapshot.json>
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-board.ts';

const out = process.argv[2] ?? 'out';
const snapFile = process.argv[3] ?? '../input/snapshot.json';
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); else console.log('ok -', msg); };

const snapshot = JSON.parse(readFileSync(snapFile, 'utf8'));
const board = JSON.parse(readFileSync(join(out, 'board.json'), 'utf8'));
const rows = Array.isArray(board) ? board : board.rows;
const slugs = new Set(snapshot.protocols.map((p) => p.slug));

ok(rows.length >= 100 && rows.length <= 4000, `board rows ${rows.length} within 100..4000`);
ok(statSync(join(out, 'board.json')).size <= 8 * 1024 * 1024, 'board.json within 8 MiB');
const seen = new Set();
let shapeOk = true;
for (const r of rows) {
  if (typeof r.slug !== 'string' || r.slug.length < 1 || r.slug.length > 128 || /\s/.test(r.slug) || seen.has(r.slug) || !slugs.has(r.slug)) shapeOk = false;
  seen.add(r.slug);
  if (typeof r.name !== 'string' || r.name.length === 0) shapeOk = false;
  if (!Number.isSafeInteger(r.rank) || r.rank < 1) shapeOk = false;
  if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 100_000_000_000_000) shapeOk = false;
  if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) shapeOk = false;
  else for (const s of r.farm_steps) if (typeof s !== 'string' || s.trim().length < 20 || s.trim().length > 600) shapeOk = false;
  if (typeof r.launch_score !== 'number' || !['S', 'A', 'B', 'C'].includes(r.tier) || !Array.isArray(r.reasons) || r.reasons.length === 0) shapeOk = false;
}
ok(shapeOk, 'every row: slug/name/rank/implied/farm_steps/score/tier/reasons valid');
const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
ok(ranks.every((v, i) => v === i + 1), 'ranks are exactly 1..N');
const byRank = rows.slice().sort((a, b) => a.rank - b.rank);
ok(byRank.every((r, i) => i === 0 || r.implied_value_usd <= byRank[i - 1].implied_value_usd), 'implied value does not rise as rank ascends');
ok(rows[0].implied_value_usd !== rows[rows.length - 1].implied_value_usd, 'implied values are not all equal');
const missing = snapshot.watchlist.filter((s) => !seen.has(s));
ok(missing.length === 0, `watchlist covered (${snapshot.watchlist.length - missing.length}/${snapshot.watchlist.length})`);

// data.js parses and matches the board
const dataText = readFileSync(join(out, 'data.js'), 'utf8');
const radar = JSON.parse(dataText.replace(/^window\.RADAR=/, '').replace(/;\n$/, ''));
ok(radar.rows.length === rows.length && radar.rows.every((r, i) => r.slug === byRank[i].slug && r.implied_value_usd === byRank[i].implied_value_usd), 'data.js matches board.json row for row');

// dashboard: files, no network addresses, referenced files present
const dashDir = join(out, 'dashboard');
const dashFiles = readdirSync(dashDir);
ok(dashFiles.includes('index.html') && dashFiles.some((f) => f.endsWith('.css')) && dashFiles.some((f) => f.endsWith('.js')), 'dashboard has index.html, a .css and a .js');
let networkFree = true;
let sourceBytes = 0;
for (const f of dashFiles) {
  const text = readFileSync(join(dashDir, f), 'utf8');
  sourceBytes += Buffer.byteLength(text, 'utf8');
  if (/https?:\/\//.test(text)) networkFree = false;
}
ok(networkFree, 'no dashboard file names an http(s) address');
ok(sourceBytes < 65536, `dashboard source ${sourceBytes} bytes fits the 65536 dossier text cap`);
const html = readFileSync(join(dashDir, 'index.html'), 'utf8');
for (const ref of ['app.css', 'app.js', '../data.js']) ok(html.includes(ref) && existsSync(join(dashDir, ref)), `index.html reference ${ref} resolves`);

// screenshots: 3-4 images within caps
const shots = readdirSync(join(out, 'screenshots')).filter((f) => !f.startsWith('.'));
ok(shots.length >= 3 && shots.length <= 4, `${shots.length} screenshots`);
for (const s of shots) {
  const size = statSync(join(out, 'screenshots', s)).size;
  ok(size <= 524288, `${s} is ${size} bytes (cap 524288)`);
}

// dossier: byte-for-byte what the vendored library rebuilds, within 1.5 MiB, source not cut
const dossier = readFileSync(join(out, 'dossier.json'));
const rebuilt = Buffer.from(buildDossier(out, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } }));
ok(dossier.equals(rebuilt), 'dossier.json matches a rebuild byte for byte');
ok(dossier.length <= 1.5 * 1024 * 1024, `dossier ${dossier.length} bytes within 1.5 MiB`);
const doc = JSON.parse(dossier.toString('utf8'));
ok(!doc.text.includes('[Cut at'), 'dossier text shows every dashboard source file whole');
ok(doc.images.length === shots.length, 'dossier carries every screenshot');

if (fails.length) {
  console.error(`\n${fails.length} check(s) failed:`);
  for (const f of fails) console.error('FAIL -', f);
  process.exit(1);
}
console.log('\nAll checks passed.');
