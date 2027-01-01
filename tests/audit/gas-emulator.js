// 在 Node 裏跑真正的 Code.gs：模擬 SpreadsheetApp／CacheService／LockService／PropertiesService／UrlFetchApp／Utilities
const fs = require('fs'), vm = require('vm'), http = require('http'), crypto = require('crypto');
const unq = v => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v);   // 試算表會把開頭的 ' 當成「文字」記號拿掉
const CODE = process.argv[2], PORT = +process.argv[3] || 8790;
function mkSheet(name) {
  const sh = { name, data: [], hidden: false };
  const ensure = (r, c) => { while (sh.data.length < r) sh.data.push([]); sh.data.forEach(row => { while (row.length < c) row.push(''); }); };
  const width = () => Math.max(0, ...sh.data.map(r => r.length));
  const range = (r, c, nr, nc) => ({
    getValues: () => { ensure(r + nr - 1, c + nc - 1); return sh.data.slice(r - 1, r - 1 + nr).map(row => row.slice(c - 1, c - 1 + nc).map(v => v)); },
    getValue: () => { ensure(r, c); return sh.data[r - 1][c - 1]; },
    setValues: vals => { ensure(r + vals.length - 1, c + vals[0].length - 1); vals.forEach((row, i) => row.forEach((v, j) => { sh.data[r - 1 + i][c - 1 + j] = unq(v); })); return rg; },
    setValue: v => { ensure(r, c); sh.data[r - 1][c - 1] = unq(v); return rg; },
    setFontWeight: () => rg, setNumberFormat: () => rg, clearContents: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (sh.data[r - 1 + i]) sh.data[r - 1 + i][c - 1 + j] = ''; return rg; },
    sort: spec => { const body = sh.data.slice(r - 1, r - 1 + nr); const col = (typeof spec === 'number' ? spec : spec.column) - c; const asc = typeof spec === 'object' && spec.ascending === false ? -1 : 1; body.sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * asc); sh.data.splice(r - 1, nr, ...body); return rg; },
  });
  let rg;
  const api = {
    getName: () => name,
    getDataRange: () => { const nr = sh.data.length, nc = width(); rg = range(1, 1, Math.max(nr, 0), Math.max(nc, 0)); const g = rg.getValues; rg.getValues = () => (nr ? g() : [[]]); return rg; },
    getRange: (a, b, c2, d) => {
      if (typeof a === 'string') { const m = a.match(/^([A-Z]+):([A-Z]+)$/); const col = m ? m[1].charCodeAt(0) - 64 : 1; rg = range(1, col, Math.max(sh.data.length, 1), 1); return rg; }
      rg = range(a, b, c2 || 1, d || 1); return rg;
    },
    appendRow: row => { sh.data.push(row.map(unq)); return api; },
    getLastRow: () => { let n = sh.data.length; while (n > 0 && sh.data[n - 1].every(v => v === '' || v == null)) n--; return n; },
    getLastColumn: () => width(),
    deleteRow: i => { sh.data.splice(i - 1, 1); },
    deleteRows: (i, n) => { sh.data.splice(i - 1, n); },
    setFrozenRows: () => api, hideSheet: () => api, showSheet: () => api, setColumnWidth: () => api, autoResizeColumns: () => api,
    _raw: sh,
  };
  return api;
}
const SHEETS = {};
const ss = {
  getSheetByName: n => SHEETS[n] || null,
  insertSheet: n => (SHEETS[n] = mkSheet(n)),
  getSheets: () => Object.values(SHEETS),
  deleteSheet: s => { delete SHEETS[s.getName()]; },
};
const cache = new Map();
const props = new Map();
const USERS = {}; // token -> {sub,name}
const ctx = {
  console,
  SpreadsheetApp: { getActive: () => ss, getActiveSpreadsheet: () => ss },
  CacheService: { getScriptCache: () => ({ get: k => { const e = cache.get(k); return e && e.exp > Date.now() ? e.v : null; }, put: (k, v, s) => cache.set(k, { v: String(v), exp: Date.now() + (s || 600) * 1000 }), remove: k => cache.delete(k) }) },
  LockService: { getScriptLock: () => ({ waitLock: () => {}, tryLock: () => true, releaseLock: () => {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, String(v)), deleteProperty: k => props.delete(k) }) },
  Session: { getScriptTimeZone: () => 'Asia/Taipei' },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(String(s), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
    DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
    formatDate: (d, tz, f) => { const x = new Date(new Date(d).getTime() + 8 * 3600e3), p = n => String(n).padStart(2, '0'); if (f === 'u') return String(x.getUTCDay() || 7);
      return String(f || 'yyyy/MM/dd').replace('yyyy', x.getUTCFullYear()).replace('MM', p(x.getUTCMonth() + 1)).replace('dd', p(x.getUTCDate())).replace('HH', p(x.getUTCHours())).replace(/\bH\b/, String(x.getUTCHours())).replace('mm', p(x.getUTCMinutes())); },
    base64Encode: s => Buffer.from(s).toString('base64'), base64Decode: s => Array.from(Buffer.from(s, 'base64')),
    newBlob: s => ({ getDataAsString: () => String(s) }),
  },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => ({ s }), s }) },
  UrlFetchApp: {
    fetch: (url, opt) => {
      const resp = (code, obj) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(obj) });
      if (url.includes('/oauth2/v2.1/verify')) {
        const t = opt.payload.id_token; const m = /^tok:([^:]+):(.*)$/.exec(t || '');
        if (t === 'expired') return resp(400, { error_description: 'IdToken expired.' });
        return m ? resp(200, { sub: m[1], name: m[2] }) : resp(400, { error_description: 'invalid' });
      }
      if (url.includes('/oauth2/v2.1/token')) { const code = opt.payload.code; const m = /^web:([^:]+):(.*)$/.exec(code || ''); return m ? resp(200, { id_token: 'tok:' + m[1] + ':' + m[2] }) : resp(400, { error_description: 'invalid code' }); }
      if (url.includes('config.js')) return { getResponseCode: () => 200, getContentText: () => 'apiKey: "FAKEKEY"' };
      if (url.includes('firestore')) return resp(404, {});
      if (url.includes('/api/push')) {   // 模擬 Cloudflare 的推播送出器：記下要送的內容；endpoint 含 gone 的回 410
        const b = JSON.parse(opt.payload);
        if (b.op === 'keys') return resp(200, { ok: true, publicKey: 'BFAKE' + 'x'.repeat(82), privateJwk: { kty: 'EC' } });
        b.messages.forEach(m => PUSHED.push({ endpoint: m.endpoint, payload: JSON.parse(m.payload), at: Date.now() }));
        return resp(200, { ok: true, results: b.messages.map(m => ({ status: /gone/.test(m.endpoint) ? 410 : 201 })) });
      }
      return resp(404, {});
    },
  },
  Date, JSON, Math, Object, Array, String, Number, RegExp, Error, Set, Map, Boolean, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
};
const PUSHED = [];
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(CODE, 'utf8') + '\n;this.__doPost = doPost; this.__setup = setup; this.__pushTick = typeof pushTick === "function" ? pushTick : null; this.__setChannelSecret = typeof setChannelSecret === "function" ? setChannelSecret : null;', ctx, { filename: 'Code.gs' });
ctx.__setup();
props.set('LINE_CHANNEL_SECRET', '0123456789abcdef0123456789abcdef');
// 管理員
SHEETS['發布者'].appendRow(['U21232f297a57a5a743894a0e4a801fc3', '管理員', '']);
const server = http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (req.url.startsWith('/__dump')) { res.writeHead(200, cors); return res.end(JSON.stringify(Object.fromEntries(Object.entries(SHEETS).map(([k, v]) => [k, v._raw.data])), null, 0)); }
  if (req.url.startsWith('/__pushes')) { res.writeHead(200, cors); return res.end(JSON.stringify(PUSHED)); }
  if (req.url.startsWith('/__tick')) { let o; try { ctx.__pushTick(); o = { ok: true }; } catch (e) { o = { ok: false, error: e.message }; } res.writeHead(200, cors); return res.end(JSON.stringify(o)); }
  if (req.url.startsWith('/__reset')) { PUSHED.length = 0; Object.keys(SHEETS).forEach(k => delete SHEETS[k]); cache.clear(); ctx.__setup(); SHEETS['發布者'].appendRow(['U21232f297a57a5a743894a0e4a801fc3', '管理員', '']); res.writeHead(200, cors); return res.end('{"ok":true}'); }
  let body = ''; req.on('data', d => body += d); req.on('end', () => {
    let out;
    try { const r = ctx.__doPost({ postData: { contents: body } }); out = r.s; } catch (e) { out = JSON.stringify({ ok: false, error: 'EMU:' + e.message }); }
    res.writeHead(200, cors); res.end(out);
  });
});
server.listen(PORT, '127.0.0.1', () => console.log('gas emu on', PORT));
