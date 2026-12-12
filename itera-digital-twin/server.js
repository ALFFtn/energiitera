'use strict';
/* Server kecil tanpa dependency: file statis dari public/, login admin, dan penyimpanan model jaringan.
   Jalankan: node server.js     (lihat README.md untuk pengaturan) */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');

const ROOT = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const BACKUPS = path.join(DATA, 'backups');
const ADMIN_FILE = path.join(DATA, 'admin.json');
const MODEL_FILE = path.join(DATA, 'model.json');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const SESSION_MS = 8 * 3600 * 1000;
const MAX_BODY = 1024 * 1024;
const PROFS = ['class', 'office', 'lab', 'lib', 'dorm', 'gor', 'pump'];
fs.mkdirSync(BACKUPS, { recursive: true });

// ---------- akun admin ----------
const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 64);
function writeAdmin(user, pw) {
  const salt = crypto.randomBytes(16);
  fs.writeFileSync(ADMIN_FILE, JSON.stringify({ user, salt: salt.toString('hex'), hash: scrypt(pw, salt).toString('hex') }), { mode: 0o600 });
}
function checkLogin(user, pw) {
  let a;
  try { a = JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8')); } catch { return false; }
  const salt = Buffer.from(a.salt, 'hex');
  const got = scrypt(String(pw), salt), want = Buffer.from(a.hash, 'hex');
  const okPw = got.length === want.length && crypto.timingSafeEqual(got, want);
  const u = Buffer.from(String(user)), v = Buffer.from(a.user);
  const okUser = u.length === v.length && crypto.timingSafeEqual(u, v);
  return okPw && okUser;
}
function askHidden(q) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = s => { if (muted) rl.output.write(s.includes('\n') ? '\n' : '*'); else rl.output.write(s); };
    rl.question(q, ans => { rl.close(); resolve(ans); });
    muted = true;
  });
}

// ---------- model jaringan ----------
let model = null; // {rev, nodes, cables}
try { model = JSON.parse(fs.readFileSync(MODEL_FILE, 'utf8')); } catch { model = null; }
const str = (v, n = 120) => String(v == null ? '' : v).slice(0, n);
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const idOk = s => typeof s === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(s);
const llOk = p => Array.isArray(p) && p.length === 2 && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90 && p.every(Number.isFinite);
function cleanModel(b) {
  if (!b || typeof b !== 'object' || !b.nodes || typeof b.nodes !== 'object' || !Array.isArray(b.cables)) return null;
  const ids = Object.keys(b.nodes);
  if (!ids.length || ids.length > 500 || b.cables.length > 2000) return null;
  const nodes = {};
  for (const id of ids) {
    const n = b.nodes[id];
    if (!idOk(id) || !n || !['pln', 'trafo', 'load', 'gen'].includes(n.kind) || !llOk(n.ll)) return null;
    const o = { name: str(n.name), kind: n.kind, ll: [n.ll[0], n.ll[1]], planned: n.planned ? 1 : 0 };
    if (n.short != null) o.short = str(n.short, 24);
    if (n.kind === 'trafo') o.kva = num(n.kva, 1, 100000, 400);
    if (n.kind === 'load' || n.kind === 'gen') {
      o.w = num(n.w, 1, 2000, 30); o.d = num(n.d, 1, 2000, 20); o.rot = num(n.rot, -3600, 3600, 0);
      o.fl = num(n.fl, 1, 100, 1); o.fh = num(n.fh, .5, 50, 3.6);
    }
    if (n.kind === 'load') { o.peak = num(n.peak, 0, 100000, 50); o.prof = PROFS.includes(n.prof) ? n.prof : 'office'; }
    if (n.kind === 'gen') o.kwp = num(n.kwp, 0, 1e6, 100);
    nodes[id] = o;
  }
  const seen = new Set(), cables = [];
  for (const c of b.cables) {
    if (!c || !idOk(c.id) || seen.has(c.id) || !nodes[c.a] || !nodes[c.b] || !['MV', 'LV'].includes(c.v)) return null;
    seen.add(c.id);
    const m = Array.isArray(c.m) ? c.m.slice(0, 200) : [];
    if (!m.every(llOk)) return null;
    const o = { id: c.id, a: c.a, b: c.b, v: c.v, m: m.map(p => [p[0], p[1]]), type: str(c.type, 80) };
    if (c.cap != null) o.cap = num(c.cap, 1, 1e6, 100);
    if (c.planned) o.planned = 1;
    if (c.tie) o.tie = 1;
    if (c.gen) o.gen = 1;
    cables.push(o);
  }
  return { nodes, cables };
}
function persistModel(m) {
  const tmp = MODEL_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(m));
  fs.renameSync(tmp, MODEL_FILE);
  try {
    fs.writeFileSync(path.join(BACKUPS, `model-${String(m.rev).padStart(6, '0')}.json`), JSON.stringify(m));
    const old = fs.readdirSync(BACKUPS).filter(f => f.startsWith('model-')).sort();
    old.slice(0, Math.max(0, old.length - 50)).forEach(f => fs.unlinkSync(path.join(BACKUPS, f)));
  } catch { /* cadangan gagal tidak boleh menggagalkan simpan */ }
}

// ---------- sesi dan pembatasan login ----------
const sessions = new Map(); // token -> exp
const fails = new Map();    // ip -> {n, reset}
setInterval(() => {
  const t = Date.now();
  for (const [k, v] of sessions) if (v < t) sessions.delete(k);
  for (const [k, v] of fails) if (v.reset < t) fails.delete(k);
}, 60000).unref();
const ipOf = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
function cookies(req) {
  const o = {};
  String(req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return o;
}
const isAdmin = req => { const t = cookies(req).itera_sid; const e = t && sessions.get(t); return !!e && e > Date.now(); };
const isHttps = req => process.env.COOKIE_SECURE === '1' || !!req.socket.encrypted || (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https');
const sidCookie = (req, val, maxAge) => `itera_sid=${val}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;

// ---------- http ----------
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://cdn.jsdelivr.net https://server.arcgisonline.com https://tile.openstreetmap.org",
  "connect-src 'self' https://cdn.jsdelivr.net https://server.arcgisonline.com https://tile.openstreetmap.org",
  "worker-src blob: https://cdn.jsdelivr.net", "child-src blob: https://cdn.jsdelivr.net", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'"
].join('; ');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
function send(req, res, code, body, headers = {}) {
  const h = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', ...headers };
  if (isHttps(req)) h['Strict-Transport-Security'] = 'max-age=15552000';
  res.writeHead(code, h);
  res.end(req.method === 'HEAD' ? undefined : body);
}
const json = (req, res, code, obj, headers = {}) => send(req, res, code, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { reject(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null')); } catch { reject(Object.assign(new Error('bad json'), { code: 400 })); } });
    req.on('error', reject);
  });
}
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}

async function api(req, res, url) {
  const route = url.pathname;
  if (req.method === 'GET' && route === '/api/model') {
    return json(req, res, 200, model || { rev: 0, empty: true });
  }
  if (req.method === 'GET' && route === '/api/me') return json(req, res, 200, { admin: isAdmin(req) });

  if (req.method === 'POST' || req.method === 'PUT') {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return json(req, res, 415, { error: 'harus JSON' });
    if (!sameOrigin(req)) return json(req, res, 403, { error: 'origin tidak cocok' });
  }

  if (req.method === 'POST' && route === '/api/login') {
    const ip = ipOf(req), f = fails.get(ip);
    if (f && f.n >= 5 && f.reset > Date.now()) return json(req, res, 429, { error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' });
    const b = await readBody(req);
    if (!b || typeof b.username !== 'string' || typeof b.password !== 'string' || b.username.length > 100 || b.password.length > 200) return json(req, res, 400, { error: 'data login tidak valid' });
    if (!checkLogin(b.username, b.password)) {
      const cur = f && f.reset > Date.now() ? f : { n: 0, reset: Date.now() + 15 * 60 * 1000 };
      cur.n++; fails.set(ip, cur);
      await new Promise(r => setTimeout(r, 500));
      return json(req, res, 401, { error: 'Nama pengguna atau kata sandi salah.' });
    }
    fails.delete(ip);
    const tok = crypto.randomBytes(32).toString('base64url');
    sessions.set(tok, Date.now() + SESSION_MS);
    return json(req, res, 200, { admin: true }, { 'Set-Cookie': sidCookie(req, tok, SESSION_MS / 1000) });
  }
  if (req.method === 'POST' && route === '/api/logout') {
    const t = cookies(req).itera_sid; if (t) sessions.delete(t);
    return json(req, res, 200, { admin: false }, { 'Set-Cookie': sidCookie(req, '', 0) });
  }
  if (req.method === 'PUT' && route === '/api/model') {
    if (!isAdmin(req)) return json(req, res, 401, { error: 'perlu login admin' });
    const b = await readBody(req);
    const clean = cleanModel(b);
    if (!clean) return json(req, res, 400, { error: 'format data tidak valid' });
    const cur = model ? model.rev : 0;
    if (Number(b.rev) !== cur) return json(req, res, 409, { error: 'data sudah diubah di tempat lain', rev: cur });
    const next = { rev: cur + 1, nodes: clean.nodes, cables: clean.cables };
    persistModel(next); model = next;
    return json(req, res, 200, { rev: next.rev });
  }
  return json(req, res, 404, { error: 'tidak ditemukan' });
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(req, res, 400, 'Bad Request'); }
  if (p.includes('\0')) return send(req, res, 400, 'Bad Request');
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return send(req, res, 403, 'Forbidden');
  fs.readFile(file, (err, buf) => {
    if (err) return send(req, res, 404, 'Tidak ditemukan', { 'Content-Type': 'text/plain; charset=utf-8' });
    const ext = path.extname(file).toLowerCase();
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' };
    if (ext === '.html') h['Content-Security-Policy'] = CSP;
    send(req, res, 200, buf, h);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    api(req, res, url).catch(e => { if (!res.headersSent) json(req, res, e.code === 413 || e.code === 400 ? e.code : 500, { error: e.code ? e.message : 'kesalahan server' }); });
  } else serveStatic(req, res, url);
});

// ---------- start ----------
async function main() {
  const cmd = process.argv[2];
  if (cmd === 'set-password') {
    const user = process.argv[3] || 'admin';
    const pw = await askHidden(`Kata sandi baru untuk "${user}" (min. 10 karakter): `);
    if (pw.length < 10) { console.error('Terlalu pendek.'); process.exit(1); }
    writeAdmin(user, pw);
    console.log('Akun admin diperbarui. Restart server tidak diperlukan, tapi sesi lama tetap berlaku sampai habis atau server di-restart.');
    return;
  }
  if (!fs.existsSync(ADMIN_FILE)) {
    const user = process.env.ADMIN_USER || 'admin';
    const gen = !process.env.ADMIN_PASSWORD;
    const pw = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    if (pw.length < 10) { console.error('ADMIN_PASSWORD minimal 10 karakter.'); process.exit(1); }
    writeAdmin(user, pw);
    console.log('\nAkun admin dibuat.');
    console.log('  Nama pengguna :', user);
    if (gen) console.log('  Kata sandi    :', pw, '  (hanya ditampilkan sekali, ganti dengan: node server.js set-password)');
    console.log('');
  }
  server.listen(PORT, HOST, () => {
    console.log(`Digital twin ITERA berjalan di http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    if (HOST === '127.0.0.1') console.log('Hanya bisa dibuka dari komputer ini. Untuk jaringan kampus: HOST=0.0.0.0 node server.js (pakai HTTPS di depannya).');
  });
}
main();
