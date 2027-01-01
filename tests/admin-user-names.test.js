// 總管理後台：使用者列名＋個人代禱卡（隱私變更）
// 後端用 vm 跑真正的 Code.gs，透過 doPost 驗證權限與回傳內容；前端驗證輸出跳脫與快取清除。
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const plain = v => JSON.parse(JSON.stringify(v));
const uidOf = name => 'U' + crypto.createHash('md5').update('admin-user-names:' + name).digest('hex');

/* ================= 後端 Code.gs：簡易試算表模擬 ================= */
function makeSheet(name) {
  const sh = { name, data: [] };
  const ensure = (r, c) => {
    while (sh.data.length < r) sh.data.push([]);
    sh.data.forEach(row => { while (row.length < c) row.push(''); });
  };
  const width = () => Math.max(0, ...sh.data.map(r => r.length));
  const range = (r, c, nr, nc) => {
    const rg = {
      getValues: () => { ensure(r + nr - 1, c + nc - 1); return sh.data.slice(r - 1, r - 1 + nr).map(row => row.slice(c - 1, c - 1 + nc)); },
      getValue: () => { ensure(r, c); return sh.data[r - 1][c - 1]; },
      setValues: vals => { ensure(r + vals.length - 1, c + vals[0].length - 1); vals.forEach((row, i) => row.forEach((v, j) => { sh.data[r - 1 + i][c - 1 + j] = v; })); return rg; },
      setValue: v => { ensure(r, c); sh.data[r - 1][c - 1] = v; return rg; },
      setFontWeight: () => rg, setNumberFormat: () => rg,
      clearContents: () => { ensure(r + nr - 1, c + nc - 1); for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) sh.data[r - 1 + i][c - 1 + j] = ''; return rg; },
    };
    return rg;
  };
  let rg;
  const api = {
    getName: () => name,
    getDataRange: () => { const nr = sh.data.length, nc = width(); rg = range(1, 1, Math.max(nr, 0), Math.max(nc, 0)); const g = rg.getValues; rg.getValues = () => (nr ? g() : [[]]); return rg; },
    getRange: (a, b, c2, d) => {
      if (typeof a === 'string') { const m = a.match(/^([A-Z]+):([A-Z]+)$/); const col = m ? m[1].charCodeAt(0) - 64 : 1; rg = range(1, col, Math.max(sh.data.length, 1), 1); return rg; }
      rg = range(a, b, c2 || 1, d || 1); return rg;
    },
    appendRow: row => { sh.data.push(row.slice()); return api; },
    getLastRow: () => { let n = sh.data.length; while (n > 0 && sh.data[n - 1].every(v => v === '' || v == null)) n--; return n; },
    getLastColumn: () => width(),
    deleteRow: i => { sh.data.splice(i - 1, 1); },
    deleteRows: (i, n) => { sh.data.splice(i - 1, n); },
    setFrozenRows: () => api, hideSheet: () => api, showSheet: () => api,
    _raw: sh,
  };
  return api;
}

function makeBackend() {
  const SHEETS = {};
  const ss = {
    getSheetByName: n => SHEETS[n] || null,
    insertSheet: n => (SHEETS[n] = makeSheet(n)),
    getSheets: () => Object.values(SHEETS),
    deleteSheet: s => { delete SHEETS[s.getName()]; },
  };
  const cache = new Map(), props = new Map();
  const ctx = {
    console, Date, JSON, Math, Object, Array, String, Number, RegExp, Error, Set, Map, Boolean, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    SpreadsheetApp: { getActive: () => ss, getActiveSpreadsheet: () => ss },
    CacheService: { getScriptCache: () => ({
      get: k => { const e = cache.get(k); return e && e.exp > Date.now() ? e.v : null; },
      put: (k, v, s) => cache.set(k, { v: String(v), exp: Date.now() + (s || 600) * 1000 }),
      remove: k => cache.delete(k),
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (props.has(k) ? props.get(k) : null),
      setProperty: (k, v) => props.set(k, String(v)),
      deleteProperty: k => props.delete(k),
    }) },
    Session: { getScriptTimeZone: () => 'Asia/Taipei' },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(String(s), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
      formatDate: (d, tz, f) => {
        const x = new Date(new Date(d).getTime() + 8 * 3600e3), p = n => String(n).padStart(2, '0');
        return String(f || 'yyyy/MM/dd').replace('yyyy', x.getUTCFullYear()).replace('MM', p(x.getUTCMonth() + 1)).replace('dd', p(x.getUTCDate())).replace('HH', p(x.getUTCHours())).replace(/\bH\b/, String(x.getUTCHours())).replace('mm', p(x.getUTCMinutes()));
      },
      base64Encode: s => Buffer.from(s).toString('base64'), base64Decode: s => Array.from(Buffer.from(s, 'base64')),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType() { return this; }, text }) },
    UrlFetchApp: {
      fetch: (url, opt) => {
        const resp = (code, obj) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(obj) });
        if (url.includes('/oauth2/v2.1/verify')) {
          const tok = String((opt && opt.payload && opt.payload.id_token) || '');
          const m = /^tok:([^:]+):(.*)$/.exec(tok);
          return m ? resp(200, { sub: m[1], name: m[2] }) : resp(400, { error_description: 'invalid' });
        }
        return resp(404, {});
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'Code.gs'), 'utf8') + '\n;this.__doPost = doPost; this.__setup = setup;', ctx);
  ctx.__setup();
  return { ctx, SHEETS, put: (sheet, rows) => { const sh = SHEETS[sheet] || (SHEETS[sheet] = makeSheet(sheet)); sh._raw.data.length = 0; rows.forEach(r => sh.appendRow(r)); } };
}

function seedWorkbook(b) {
  const U = {
    ADMIN: uidOf('admin'), TARGET: uidOf('target'), OTHER: uidOf('other'),
    CREATOR: uidOf('creator'), COADMIN: uidOf('coadmin'), NORMAL: uidOf('normal'),
  };
  const days = ['家人', '親戚', '好友', '同事(學)', '鄰居', '聖徒', '馬路'];
  const cardData = { days: days.map((cat, i) => ({ cat, names: i === 0 ? ['王小明', '只在我的代禱卡'] : i === 1 ? ['祕密卡名'] : [] })) };
  const otherCard = { days: days.map((cat, i) => ({ cat, names: i === 0 ? ['別人的卡名'] : [] })) };
  const t1 = new Date('2027-01-01T01:02:03Z');
  const t2 = new Date('2027-01-02T04:05:06Z');
  const cardAt = new Date('2027-01-03T06:07:08Z');
  b.put('發布者', [['LINE userId', '名稱', '備註'], [U.ADMIN, '管理員', '']]);
  b.put('代禱牆', [
    ['代禱牆代碼', '標題', '標語', '經文', '說明', '排', '允許新增排', '色調', '開放', '建立者', '建立時間'],
    ['W1', '開放牆', '', '', '', JSON.stringify(['一排']), true, 'pom', true, `建立者 (${U.CREATOR})`, t1],
    ['W2', '停止牆', '', '', '', JSON.stringify(['二排']), true, 'leaf', false, `目標 (${U.TARGET})`, t2],
  ]);
  b.put('代禱名單', [
    ['紀錄代碼', '時間', '代禱牆代碼', '排', '名字', '填寫者', '填寫者 userId'],
    ['N1', t1, 'W1', '一排', '王小明', '目標', U.TARGET],
    ['N2', t2, 'W2', '二排', '另一個名字', '目標', U.TARGET],
    ['N3', t1, 'W1', '一排', '已刪牆名字', '目標', U.TARGET],
    ['N4', t2, 'W1', '一排', '別人的名字', '別人', U.OTHER],
  ]);
  // 修正 N3 所屬牆不存在，用來驗證「已刪除」狀態
  b.SHEETS['代禱名單']._raw.data[3][2] = 'W_DEL';
  b.put('代禱卡', [
    ['LINE userId', 'LINE名稱', '名單', '更新時間'],
    [U.TARGET, '目標', JSON.stringify(cardData), cardAt],
    [U.OTHER, '別人', JSON.stringify(otherCard), t1],
  ]);
  b.put('參與紀錄', [
    ['LINE userId', '代禱牆代碼', '最後開啟', '加入時間', 'LINE名稱', '角色'],
    [U.TARGET, 'W1', t1, t1, '目標', 'member'],
    [U.COHADMIN, 'W1', t1, t1, '協助', 'admin'],
  ]);
  b.put('通知', [['LINE userId', 'LINE名稱', 'endpoint', 'p256dh', 'auth', '提醒時間', '開啟', '時區', '語言', '裝置', '最後送出', '建立', '更新']]);
  b.put('登入', [['通行證', 'LINE userId', 'LINE名稱', '到期', '建立'], ['SECRET_PASS_TOKEN', U.TARGET, '目標', new Date('2030-01-01T00:00:00Z'), t1]]);
  b.put('登入紀錄', [['時間', 'LINE userId', 'LINE名稱', '種類', '方式', '裝置', '國家', '城市', '緯度', '經度']]);
  b.put('舊代禱卡', [['同步碼雜湊', '名單', '舊站更新時間', '名字數', '來源', '接回者', '接回時間'], ['OLDHASH', JSON.stringify({ days: [] }), 1, 0, '匯出檔', '舊站秘密同步碼 (U' + '0'.repeat(32) + ')', t1]]);
  return { U, times: { t1, t2, cardAt } };
}

function post(b, body) {
  const out = b.ctx.__doPost({ postData: { contents: JSON.stringify(body) } });
  return JSON.parse(out.text);
}
const token = (uid, name = 'u') => `tok:${uid}:${name}`;

test('admin can read one user\'s wall names and personal card details', () => {
  const b = makeBackend(); const { U, times } = seedWorkbook(b);
  const sess = post(b, { action: 'session', idToken: token(U.ADMIN, '管理員') });
  assert.equal(sess.ok, true, sess.error);
  const before = plain(Object.fromEntries(Object.entries(b.SHEETS).map(([k, v]) => [k, v._raw.data])));
  const r = post(b, { action: 'adminUser', session: sess.token, uid: U.TARGET });
  assert.equal(r.ok, true, r.error);
  // 個人代禱卡：依星期／類別分組，更新時間，標示是否也在牆上
  assert.ok(r.card);
  assert.equal(r.card.updatedAt, times.cardAt.getTime());
  assert.equal(r.cardUpdatedAt, times.cardAt.getTime());
  assert.equal(r.cardCount, 3);
  assert.equal(r.card.days.length, 7);
  assert.equal(r.card.days[0].weekday, 0);
  assert.equal(r.card.days[0].cat, '家人');
  assert.deepEqual(plain(r.card.days[0].names), [
    { name: '王小明', onWall: true },
    { name: '只在我的代禱卡', onWall: false },
  ]);
  // 牆上列名：時間、排、牆狀態（開放／停止填寫／已刪除）
  const w1 = r.listed.find(w => w.id === 'W1');
  const w2 = r.listed.find(w => w.id === 'W2');
  const wd = r.listed.find(w => w.id === 'W_DEL');
  assert.equal(w1.status, 'open');
  assert.equal(w2.status, 'closed');
  assert.equal(wd.status, 'deleted');
  assert.equal(wd.exists, false);
  assert.equal(w1.names[0].group, '一排');
  assert.equal(w1.names[0].time, times.t1.getTime());
  // 只回傳指定使用者，不含其他人的資料、通行證、舊站資料
  const text = JSON.stringify(r);
  for (const forbidden of ['別人的卡名', '別人的名字', 'SECRET_PASS_TOKEN', '舊站秘密同步碼', 'OLDHASH']) {
    assert.equal(text.includes(forbidden), false, forbidden);
  }
  // 只讀：不新增欄位或修改任何工作表
  const after = plain(Object.fromEntries(Object.entries(b.SHEETS).map(([k, v]) => [k, v._raw.data])));
  assert.deepEqual(after, before);
});

test('adminUser rejects unauthenticated, normal, self, wall creator and co-admin users', () => {
  const b = makeBackend(); const { U } = seedWorkbook(b);
  const anon = post(b, { action: 'adminUser', uid: U.TARGET });
  assert.equal(anon.ok, false);
  for (const [label, uid] of [['normal', U.NORMAL], ['self', U.TARGET], ['creator', U.CREATOR], ['coadmin', U.COHADMIN]]) {
    const r = post(b, { action: 'adminUser', idToken: token(uid, label), uid: U.TARGET });
    assert.equal(r.ok, false, label);
    assert.match(r.error, /只有總管理者可以使用這個功能/, label);
    assert.equal('card' in r, false, label);
  }
});

test('adminUser handles a user without a card and rejects an invalid uid', () => {
  const b = makeBackend(); const { U } = seedWorkbook(b);
  const none = post(b, { action: 'adminUser', idToken: token(U.ADMIN, '管理員'), uid: U.CREATOR });
  assert.equal(none.ok, true, none.error);
  assert.equal(none.card, null);
  assert.equal(none.cardCount, 0);
  assert.equal(none.cardUpdatedAt, 0);
  const bad = post(b, { action: 'adminUser', idToken: token(U.ADMIN, '管理員'), uid: 'not-a-uid' });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /找不到這位使用者/);
});

test('adminOverview and adminUsage do not leak personal card names', () => {
  const b = makeBackend(); const { U } = seedWorkbook(b);
  const admin = token(U.ADMIN, '管理員');
  for (const action of ['adminOverview', 'adminUsage']) {
    const r = post(b, { action, idToken: admin });
    assert.equal(r.ok, true, r.error);
    const text = JSON.stringify(r);
    for (const secret of ['只在我的代禱卡', '祕密卡名', '別人的卡名']) {
      assert.equal(text.includes(secret), false, `${action} leaked ${secret}`);
    }
  }
});

/* ================= 前端 index.html ================= */
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appScript = html.match(/<script>\n(const i18n[\s\S]*)<\/script>/)[1].replace(/\nmain\(\);\s*$/, '\n');

function makeStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: i => [...map.keys()][i] ?? null, getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
}
function makeEl() {
  return { innerHTML: '', textContent: '', value: '', dataset: {}, style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, remove() {}, scrollIntoView() {} };
}
function frontend() {
  const els = {};
  const doc = { title: '', documentElement: { dataset: {}, style: { setProperty() {}, removeProperty() {} }, setAttribute() {} }, body: makeEl(), head: makeEl(),
    getElementById: id => els[id] || (els[id] = makeEl()), querySelector: () => null, querySelectorAll: () => [], createElement: makeEl, addEventListener() {} };
  const win = { console, URL, URLSearchParams, TextEncoder, TextDecoder, Uint8Array, AbortController, setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: () => 0, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
    crypto: { getRandomValues: a => crypto.randomFillSync(a) }, localStorage: makeStorage(), sessionStorage: makeStorage(),
    location: { origin: 'https://praywall.pages.dev', pathname: '/', search: '?demo', hash: '', href: 'https://praywall.pages.dev/?demo', replace() {} },
    history: { replaceState() {} }, navigator: { userAgent: 'Mozilla/5.0', language: 'zh-TW', languages: ['zh-TW'], standalone: false },
    matchMedia: () => ({ matches: false, addEventListener() {} }), document: doc, addEventListener() {}, removeEventListener() {}, scrollTo() {}, innerHeight: 800,
    fetch: async () => { throw new Error('no network in tests'); }, _toasts: [] };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(root, 'i18n.js'), 'utf8'), ctx);
  vm.runInContext(appScript, ctx);
  vm.runInContext('toast = m => { _toasts.push(String(m)); };', ctx);
  return ctx;
}

test('frontend detail and summary escape user data and show card before wall names', () => {
  const ctx = frontend();
  const evil = '<img src=x onerror=alert(1)>';
  const uid = uidOf('frontend');
  const ts = Date.UTC(2027, 0, 2, 3, 4, 5);
  const data = {
    card: { updatedAt: ts, days: [{ weekday: 0, cat: evil, names: [{ name: evil, onWall: true }, { name: '卡上名字', onWall: false }] }] },
    cardCount: 2,
    listed: [{ id: 'W1', title: evil, exists: true, status: 'open', names: [{ name: evil, group: evil, time: ts }] }],
    joined: [], created: [], push: [],
  };
  vm.runInContext(`AUSER[${JSON.stringify(uid)}] = ${JSON.stringify(data)};`, ctx);
  const detail = vm.runInContext(`userDetailHtml(${JSON.stringify(uid)})`, ctx);
  assert.equal(detail.includes('<img'), false);
  assert.ok(detail.includes('&lt;img'));
  assert.ok(detail.indexOf('id="' + uid) === -1); // 不意外輸出其他 id 內容
  const cardIndex = detail.indexOf('卡上名字');
  const listedIndex = detail.indexOf('在代禱牆列的名字');
  assert.ok(cardIndex >= 0 && listedIndex >= 0 && cardIndex < listedIndex, 'card should appear before listed wall names');
  assert.ok(detail.includes('data-aw="W1"'), 'wall link should still open the wall');
  assert.ok(detail.includes('也在牆上'));
  assert.ok(detail.includes('開放'));
  assert.equal(detail.includes('title="' + evil + '"'), false);

  const U = { users: [{ id: uid, name: evil, last: ts, card: 2, listed: 1, joined: 0, created: 0, old: false, push: '', dev: '', city: '', country: '', logins: 1, activeDays: 1, first: ts }], events: [] };
  const list = vm.runInContext(`usersHtml(${JSON.stringify(U)})`, ctx);
  assert.equal(list.includes('<img'), false);
  assert.ok(list.includes('&lt;img'));
  assert.match(list, /class="au-head"[^>]*aria-expanded="false"/);
  assert.ok(list.includes('<div class="au-tags">'));
  assert.ok(list.includes('<p class="au-meta">'));
  // 恢復 v1.23.0 版面：只有名字／最近時間是原本的按鈕，tags／meta 不在整列大按鈕裏
  const headStart = list.indexOf('class="au-head"');
  const headEnd = list.indexOf('</button>', headStart);
  assert.ok(headStart >= 0 && headEnd > headStart);
  assert.ok(list.indexOf('au-tags') > headEnd && list.indexOf('au-meta') > headEnd);
  // 明確的「查看名字」按鈕，展開後可收起
  assert.ok(list.includes('au-actions'));
  assert.ok(list.includes('查看名字'));
  assert.match(list, /data-uo="[^"]+"[^>]*aria-expanded="false"[^>]*>查看名字<\/button>/);
  vm.runInContext(`UOPEN = ${JSON.stringify(uid)};`, ctx);
  const opened = vm.runInContext(`usersHtml(${JSON.stringify(U)})`, ctx);
  assert.ok(opened.includes('收起名字'));
  assert.ok(opened.includes('data-aw="W1"'), '牆上名字的按鈕要保留在詳情裏');
  const openedHeadEnd = opened.indexOf('</button>', opened.indexOf('class="au-head"'));
  assert.ok(opened.indexOf('data-aw="W1"') > openedHeadEnd, '牆名按鈕不可包在整列按鈕裏');
  vm.runInContext(`UOPEN = '';`, ctx);
});

test('frontend keeps old backend count-only card view and offers retry on error', () => {
  const ctx = frontend();
  const uid = uidOf('old-backend');
  const ts = Date.UTC(2027, 0, 2, 3, 4, 5);
  const data = {
    listed: [{ id: 'W1', title: '舊牆', exists: true, names: [{ name: '牆上的名字', group: '一排', time: ts }] }],
    joined: [], created: [], cardCount: 2, push: [],
  };
  vm.runInContext(`AUSER[${JSON.stringify(uid)}] = ${JSON.stringify(data)};`, ctx);
  const detail = vm.runInContext(`userDetailHtml(${JSON.stringify(uid)})`, ctx);
  assert.ok(detail.includes('代禱卡上有 2 個名字'));
  assert.ok(detail.includes('只有本人和系統看得到內容'));
  assert.equal(detail.includes('最後更新'), false);
  assert.ok(detail.includes('牆上的名字'));
  assert.ok(detail.includes('一排'));

  vm.runInContext(`AUSER[${JSON.stringify(uid)}] = { error: '<b>失敗</b>' };`, ctx);
  const err = vm.runInContext(`userDetailHtml(${JSON.stringify(uid)})`, ctx);
  assert.equal(err.includes('<b>失敗</b>'), false);
  assert.ok(err.includes('&lt;b&gt;失敗&lt;/b&gt;'));
  assert.ok(err.includes('data-uret='));
  assert.ok(err.includes('再試一次'));
});

test('setSession keeps admin overview data on a new token, clears personal details, and logout clears all', () => {
  const ctx = frontend();
  vm.runInContext(`
    recordVisit = () => {};
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'old', expires: Date.now() + 864e5 }));
    ADMIN = { walls: [] }; USAGE = { users: [{ name: 'x' }] }; WORLD = { world: {} };
    WSEL = new Set(['W1']); APEEK.clear(); APEEK.add('W2');
    AUSER = { u1: { card: { days: [] } } }; AUSER_REQ = { u1: 1 }; UOPEN = 'u1';
    setSession({ token: 'new', expires: Date.now() + 864e5 });
  `, ctx);
  // 新 token（初始並行登入／session 更新）不清總管理後台資料
  assert.notEqual(vm.runInContext('ADMIN', ctx), null);
  assert.notEqual(vm.runInContext('USAGE', ctx), null);
  assert.notEqual(vm.runInContext('WORLD', ctx), null);
  assert.equal(vm.runInContext('WSEL.has("W1")', ctx), true);
  assert.equal(vm.runInContext('APEEK.has("W2")', ctx), true);
  // 個人詳情不清給不同帳號看，未完成請求也失效
  assert.equal(vm.runInContext('Object.keys(AUSER).length', ctx), 0);
  assert.equal(vm.runInContext('Object.keys(AUSER_REQ).length', ctx), 0);

  vm.runInContext(`
    ADMIN = { walls: [] }; USAGE = { users: [] }; WORLD = { world: {} };
    AUSER = { u2: {} }; AUSER_REQ = { u2: 2 }; UOPEN = 'u2'; WSEL.add('W9'); APEEK.add('W9');
    setSession(null);
  `, ctx);
  assert.equal(vm.runInContext('Object.keys(AUSER).length', ctx), 0);
  assert.equal(vm.runInContext('Object.keys(AUSER_REQ).length', ctx), 0);
  assert.equal(vm.runInContext('ADMIN', ctx), null);
  assert.equal(vm.runInContext('USAGE', ctx), null);
  assert.equal(vm.runInContext('WORLD', ctx), null);
  assert.equal(vm.runInContext('UOPEN', ctx), '');
  assert.equal(vm.runInContext('WSEL.size', ctx), 0);
  assert.equal(vm.runInContext('APEEK.size', ctx), 0);
});

test('admin walls pane still renders original buttons after a new session token', () => {
  const ctx = frontend();
  const wall = { id: 'W1', title: '開放牆', creator: '我', open: true, total: 2, filled: 1, unfilled: 0, created: '2027/01/01', list: [{ name: '一排', names: [{ name: '甲', by: '我' }] }] };
  const admin = { stats: { walls: 1, open: 1, names: 2, fillers: 1, cardUsers: 1, cardNames: 1 }, old: { lists: 0, claimed: 0 }, walls: [wall] };
  vm.runInContext(`
    recordVisit = () => {};
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'old', expires: Date.now() + 864e5 }));
    ATAB = 'walls'; ROUTE = { view: 'admin' };
    ADMIN = ${JSON.stringify(admin)}; USAGE = { users: [] }; WORLD = { world: {} };
    WSEL = new Set(['W1']); APEEK.clear(); APEEK.add('W1');
    drawAdmin();
    setSession({ token: 'new', expires: Date.now() + 864e5 });
    drawAdmin();
  `, ctx);
  const html = ctx.document.getElementById('app').innerHTML;
  assert.ok(html.includes('代禱牆與設定'));
  assert.ok(html.includes('id="a-q"'));
  assert.ok(html.includes('id="a-all"'));
  assert.ok(html.includes('id="a-copy"'));
  assert.ok(html.includes('data-ws="W1"'));
  assert.ok(html.includes('data-peek="W1"'));
  assert.ok(html.includes('收起名字'));
  assert.ok(html.includes('甲'), '已展開的牆上名字要保留');
  assert.equal(vm.runInContext('ADMIN.stats.walls', ctx), 1);
  assert.equal(vm.runInContext('WSEL.has("W1")', ctx), true);
  assert.equal(vm.runInContext('APEEK.has("W1")', ctx), true);
});

test('drawAdmin with null ADMIN does not crash or navigate outside the admin backend', () => {
  const ctx = frontend();
  vm.runInContext(`ROUTE = { view: 'tabs' }; ADMIN = null; ATAB = 'walls'; TAB = 'card';`, ctx);
  const before = vm.runInContext('$app.innerHTML', ctx);
  vm.runInContext('drawAdmin();', ctx);
  assert.equal(vm.runInContext('$app.innerHTML', ctx), before);
  assert.equal(vm.runInContext('ROUTE.view', ctx), 'tabs');
  assert.equal(vm.runInContext('TAB', ctx), 'card');
});

test('old and new backend user details both render through loadUserDetail', async () => {
  const ctx = frontend();
  const uid = uidOf('both-backends');
  const ts = Date.UTC(2027, 0, 2, 3, 4, 5);
  const U = { users: [{ id: uid, name: '雙後端', last: ts, card: 1, listed: 1, joined: 0, created: 0, old: false, push: '', dev: '', city: '', country: '', logins: 1, activeDays: 1, first: ts }], events: [] };
  const oldPayload = { listed: [{ id: 'W1', title: '舊後端牆', exists: true, names: [{ name: '舊後端牆名', group: '一排', time: ts }] }], joined: [], created: [], cardCount: 2, push: [] };
  const newPayload = { card: { updatedAt: ts, days: [{ weekday: 0, cat: '家人', names: [{ name: '新後端卡名', onWall: true }] }] }, cardCount: 1, listed: [{ id: 'W1', title: '新後端牆', exists: true, status: 'open', names: [{ name: '新後端牆名', group: '一排', time: ts }] }], joined: [], created: [], push: [] };
  let payload = oldPayload;
  ctx.__api = (action) => {
    if (action === 'adminUsage') return Promise.resolve(U);
    if (action === 'adminUser') return Promise.resolve(payload);
    return Promise.reject(new Error('unexpected action ' + action));
  };
  vm.runInContext(`api = (action, data) => __api(action, data); ATAB = 'users'; USAGE = ${JSON.stringify(U)}; UOPEN = ${JSON.stringify(uid)}; AUSER = {}; AUSER_REQ = {}; AUSER_SEQ = 0;`, ctx);
  await vm.runInContext(`loadUserDetail(${JSON.stringify(uid)}, true)`, ctx);
  const oldView = vm.runInContext(`userDetailHtml(${JSON.stringify(uid)})`, ctx);
  assert.ok(oldView.includes('代禱卡上有 2 個名字'));
  assert.ok(oldView.includes('舊後端牆名'));
  const oldPane = ctx.document.getElementById('manage-pane').innerHTML;
  assert.ok(oldPane.includes('舊後端牆名'));

  payload = newPayload;
  await vm.runInContext(`loadUserDetail(${JSON.stringify(uid)}, true)`, ctx);
  const newView = vm.runInContext(`userDetailHtml(${JSON.stringify(uid)})`, ctx);
  assert.ok(newView.includes('新後端卡名'));
  assert.ok(newView.includes('也在牆上'));
  assert.ok(newView.includes('新後端牆名'));
  assert.ok(newView.indexOf('新後端卡名') < newView.indexOf('新後端牆名'));
  const newPane = ctx.document.getElementById('manage-pane').innerHTML;
  assert.ok(newPane.includes('新後端卡名'));
});

const flush = () => new Promise(r => setTimeout(r, 0));
function setupDeferredAdminApi(ctx, U) {
  const calls = [];
  const pending = [];
  ctx.__api = (action, data) => {
    calls.push({ action, data });
    if (action === 'adminUsage') return Promise.resolve(U);
    if (action === 'adminUser') return new Promise(resolve => pending.push({ uid: data.uid, resolve }));
    return Promise.reject(new Error('unexpected action ' + action));
  };
  vm.runInContext('api = (action, data) => __api(action, data);', ctx);
  return { calls, pending };
}

test('drawUsagePane click handler actually requests adminUser and shows detail', async () => {
  const ctx = frontend();
  const uid = uidOf('click-user');
  const ts = Date.UTC(2027, 0, 2, 3, 4, 5);
  const U = { users: [{ id: uid, name: '點選的人', last: ts, card: 1, listed: 0, joined: 0, created: 0, old: false, push: '', dev: '', city: '', country: '', logins: 1, activeDays: 1, first: ts }], events: [] };
  const detail = { card: { updatedAt: ts, days: [{ weekday: 0, cat: '家人', names: [{ name: '點開看到的卡片名字', onWall: false }] }] }, cardCount: 1, listed: [], joined: [], created: [], push: [] };
  const calls = [];
  ctx.__api = (action, data) => {
    calls.push({ action, data });
    if (action === 'adminUsage') return Promise.resolve(U);
    if (action === 'adminUser') return Promise.resolve(detail);
    return Promise.reject(new Error('unexpected action ' + action));
  };
  vm.runInContext('api = (action, data) => __api(action, data);', ctx);
  const button = { dataset: { uo: uid }, onclick: null };
  ctx.document.querySelectorAll = sel => (sel === '[data-uo]' ? [button] : []);
  vm.runInContext(`ATAB = 'users'; USAGE = ${JSON.stringify(U)}; UOPEN = ''; AUSER = {}; AUSER_REQ = {}; AUSER_SEQ = 0;`, ctx);
  await vm.runInContext('drawUsagePane()', ctx);
  assert.equal(typeof button.onclick, 'function');
  button.onclick();
  await flush(); await flush();
  const userCalls = calls.filter(c => c.action === 'adminUser');
  assert.equal(userCalls.length, 1);
  assert.equal(userCalls[0].data.uid, uid);
  const stored = vm.runInContext(`JSON.stringify(AUSER[${JSON.stringify(uid)}])`, ctx);
  assert.ok(stored.includes('點開看到的卡片名字'));
  const pane = ctx.document.getElementById('manage-pane').innerHTML;
  assert.ok(pane.includes('點開看到的卡片名字'));
});

test('stale adminUser response after refresh does not overwrite the new response', async () => {
  const ctx = frontend();
  const uid = uidOf('refresh-race');
  const ts = Date.UTC(2027, 0, 2, 3, 4, 5);
  const U = { users: [{ id: uid, name: '重新整理的人', last: ts, card: 1, listed: 0, joined: 0, created: 0, old: false, push: '', dev: '', city: '', country: '', logins: 1, activeDays: 1, first: ts }], events: [] };
  const { pending } = setupDeferredAdminApi(ctx, U);
  const detail = name => ({ card: { updatedAt: ts, days: [{ weekday: 0, cat: '家人', names: [{ name, onWall: false }] }] }, cardCount: 1, listed: [], joined: [], created: [], push: [] });
  vm.runInContext(`ATAB = 'users'; USAGE = ${JSON.stringify(U)}; UOPEN = ${JSON.stringify(uid)}; AUSER = {}; AUSER_REQ = {}; AUSER_SEQ = 0;`, ctx);
  vm.runInContext(`loadUserDetail(${JSON.stringify(uid)}, true);`, ctx);
  assert.equal(pending.length, 1);
  const oldSeq = vm.runInContext(`AUSER_REQ[${JSON.stringify(uid)}]`, ctx);
  vm.runInContext('drawAdmin();', ctx);
  await flush();
  await vm.runInContext("$('manage-refresh').onclick()", ctx);
  assert.equal(pending.length, 2);
  const newSeq = vm.runInContext(`AUSER_REQ[${JSON.stringify(uid)}]`, ctx);
  assert.ok(newSeq > oldSeq, `sequence should keep increasing across refresh (${oldSeq} -> ${newSeq})`);
  pending[1].resolve(detail('重新整理後的新內容'));
  await flush(); await flush();
  pending[0].resolve(detail('重新整理前的舊內容'));
  await flush(); await flush();
  const stored = vm.runInContext(`JSON.stringify(AUSER[${JSON.stringify(uid)}])`, ctx);
  assert.ok(stored.includes('重新整理後的新內容'));
  assert.equal(stored.includes('重新整理前的舊內容'), false);
  const pane = ctx.document.getElementById('manage-pane').innerHTML;
  assert.ok(pane.includes('重新整理後的新內容'));
  assert.equal(pane.includes('重新整理前的舊內容'), false);
});

test('stale adminUser response after logout does not overwrite the new response', async () => {
  const ctx = frontend();
  const uid = uidOf('logout-race');
  const ts = Date.UTC(2027, 0, 2, 3, 4, 5);
  const U = { users: [{ id: uid, name: '登出的人', last: ts, card: 1, listed: 0, joined: 0, created: 0, old: false, push: '', dev: '', city: '', country: '', logins: 1, activeDays: 1, first: ts }], events: [] };
  const { pending } = setupDeferredAdminApi(ctx, U);
  const detail = name => ({ card: { updatedAt: ts, days: [{ weekday: 0, cat: '家人', names: [{ name, onWall: false }] }] }, cardCount: 1, listed: [], joined: [], created: [], push: [] });
  vm.runInContext(`ATAB = 'users'; USAGE = ${JSON.stringify(U)}; UOPEN = ${JSON.stringify(uid)}; AUSER = {}; AUSER_REQ = {}; AUSER_SEQ = 0;`, ctx);
  vm.runInContext(`loadUserDetail(${JSON.stringify(uid)}, true);`, ctx);
  assert.equal(pending.length, 1);
  const oldSeq = vm.runInContext(`AUSER_REQ[${JSON.stringify(uid)}]`, ctx);
  vm.runInContext(`
    recordVisit = () => {};
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'old', expires: Date.now() + 864e5 }));
    setSession(null);
  `, ctx);
  assert.equal(vm.runInContext('Object.keys(AUSER).length', ctx), 0);
  vm.runInContext(`ATAB = 'users'; USAGE = ${JSON.stringify(U)}; UOPEN = ${JSON.stringify(uid)}; loadUserDetail(${JSON.stringify(uid)}, true);`, ctx);
  assert.equal(pending.length, 2);
  const newSeq = vm.runInContext(`AUSER_REQ[${JSON.stringify(uid)}]`, ctx);
  assert.ok(newSeq > oldSeq, `sequence should keep increasing across logout (${oldSeq} -> ${newSeq})`);
  pending[1].resolve(detail('登出後的新內容'));
  await flush(); await flush();
  pending[0].resolve(detail('登出前的舊內容'));
  await flush(); await flush();
  const stored = vm.runInContext(`JSON.stringify(AUSER[${JSON.stringify(uid)}])`, ctx);
  assert.ok(stored.includes('登出後的新內容'));
  assert.equal(stored.includes('登出前的舊內容'), false);
  const pane = ctx.document.getElementById('manage-pane').innerHTML;
  assert.ok(pane.includes('登出後的新內容'));
  assert.equal(pane.includes('登出前的舊內容'), false);
});
