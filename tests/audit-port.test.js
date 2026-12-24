// 從 audit-fix-2026-12 移植的安全修正回歸測試：代禱牆成員權限、試算表公式注入、舊站連線失敗
// （代禱卡多裝置衝突改用 main 的三方合併 saveCard(user, card, base)，這裏只確認它和公式防護一起運作）
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const plain = v => JSON.parse(JSON.stringify(v));

/* ================= 後端 Code.gs ================= */
function backend() {
  const ctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(root, 'Code.gs'), 'utf8'), ctx);
  vm.runInContext('withLock = fn => fn();', ctx);
  return ctx;
}

test('non-members cannot remove or edit names on a wall', () => {
  const ctx = backend();
  vm.runInContext(`findWall = () => ({ row: [] }); rowToWall = () => ({ groups: [], allowAdd: true }); canManage = () => false; memberOf = () => ({ row: null });
    sheet = () => { throw new Error('should not touch the names sheet'); };`, ctx);
  for (const call of ["removeName({userId:'outsider'}, 'W1', 'N1')", "removeNames({userId:'outsider'}, 'W1', ['N1'])", "editName({userId:'outsider'}, 'W1', 'N1', '新名字', '排')"]) {
    assert.throws(() => vm.runInContext(call, ctx), /請先加入這面代禱牆/, call);
  }
});

test('members and managers can still remove their names', () => {
  const ctx = backend();
  vm.runInContext(`let deleted = []; findWall = () => ({ row: [] }); canManage = () => false; memberOf = () => ({ row: ['u1', 'W1'] }); buildView = () => ({ ok: 1 });
    sheet = () => ({ getDataRange: () => ({ getValues: () => [['h'], ['N1', new Date(), 'W1', '排', '名字', '我', 'u1']] }), deleteRow: i => deleted.push(i) });`, ctx);
  vm.runInContext("removeName({userId:'u1'}, 'W1', 'N1')", ctx);
  assert.deepEqual(plain(vm.runInContext('deleted', ctx)), [2]);
  vm.runInContext("deleted = []; memberOf = () => ({ row: null }); canManage = () => true; removeNames({userId:'admin'}, 'W1', ['N1'])", ctx);
  assert.deepEqual(plain(vm.runInContext('deleted', ctx)), [2]);
});

test('sheetText neutralises spreadsheet formulas', () => {
  const ctx = backend();
  const s = v => vm.runInContext(`sheetText(${JSON.stringify(v)})`, ctx);
  assert.equal(s('=HYPERLINK("x")'), "'=HYPERLINK(\"x\")");
  assert.equal(s('+886912'), "'+886912");
  assert.equal(s('-1'), "'-1");
  assert.equal(s('@me'), "'@me");
  assert.equal(s('王小明'), '王小明');
  assert.equal(vm.runInContext('sheetText(null)', ctx), '');
});

test('names, groups and LINE names are written through sheetText', () => {
  const ctx = backend();
  vm.runInContext(`let written = null; findWall = () => ({ row: [], sh: { getRange: () => ({ setValue() {} }) }, index: 2 });
    rowToWall = () => ({ groups: ['=排'], allowAdd: true, open: true }); canManage = () => true; memberOf = () => ({ row: null });
    buildView = () => ({}); rows = () => []; Utilities = { getUuid: () => '0123456789abcdef' };
    sheet = () => ({ getLastRow: () => 1, getDataRange: () => ({ getValues: () => [['h']] }), getRange: () => ({ setValues: v => { written = v; } }) });`, ctx);
  vm.runInContext("addNames({ userId: 'u1', displayName: '=evil()' }, 'W1', '=排', ['+886912'])", ctx);
  const row = plain(vm.runInContext('written', ctx))[0];
  assert.equal(row[3], "'=排");
  assert.equal(row[4], "'+886912");
  assert.equal(row[5], "'=evil()");
  assert.equal(row[6], 'u1');
});

test('saveCard (main three-way merge) keeps names added elsewhere and writes the LINE name through sheetText', () => {
  const ctx = backend();
  vm.runInContext(`let stored = blankCard(), row = null; stored.days[0].names.push('乙');
    readCard = () => stored; findCardRow = () => ({ index: 0, sh: { appendRow: v => { row = v; stored = JSON.parse(v[2]); } } });`, ctx);
  const r = vm.runInContext("(() => { const c = blankCard(); c.days[0].names.push('甲'); return saveCard({ userId: 'u', displayName: '=evil()' }, c, blankCard()); })()", ctx);
  assert.deepEqual(plain(r.card.days[0].names), ['甲', '乙']);
  assert.equal(vm.runInContext('row[1]', ctx), "'=evil()");
});

test('claimOld reports a connection failure instead of "not found", but still uses a saved copy', () => {
  const ctx = backend();
  const data = { days: [{ cat: '家人', names: ['甲'] }] };
  vm.runInContext(`sha256Hex = () => 'id'; oldApiKey = () => 'k'; validOldData = d => !!(d && d.days); countNames = () => 1;
    UrlFetchApp = { fetch: () => ({ getResponseCode: () => 503, getContentText: () => '' }) };
    let saved = 0; const sheetRows = {};
    oldSheet = () => ({ getRange: () => ({ getValues: () => [sheetRows.row], setValues() {} }), appendRow() {}, getLastRow: () => saved ? 2 : 1 });
    findOldRow = () => saved;`, ctx);
  assert.throws(() => vm.runInContext("claimOld({ userId: 'u' }, 'ABCDEFGHJKLMNPQRSTUV')", ctx), /舊站連線失敗/);
  ctx.oldRow = ['id', JSON.stringify(data), 5, 1, '匯出檔', '', ''];
  vm.runInContext('saved = 2; sheetRows.row = oldRow;', ctx);
  const r = vm.runInContext("claimOld({ userId: 'u' }, 'ABCDEFGHJKLMNPQRSTUV')", ctx);
  assert.equal(r.found, true);
  // 舊站確定沒有（404）而且這裏也沒有：回「沒有找到」
  vm.runInContext("saved = 0; UrlFetchApp = { fetch: () => ({ getResponseCode: () => 404, getContentText: () => '' }) };", ctx);
  assert.equal(vm.runInContext("claimOld({ userId: 'u' }, 'ABCDEFGHJKLMNPQRSTUV')", ctx).found, false);
});

/* ================= 前端 index.html ================= */
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appScript = html.match(/<script>\n(const i18n[\s\S]*)<\/script>/)[1].replace(/\nmain\(\);\s*$/, '\n');

function makeStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: i => [...map.keys()][i] ?? null, getItem: k => map.has(k) ? map.get(k) : null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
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
test('old sync code lookup failure keeps the move data for the next visit', async () => {
  const ctx = frontend();
  vm.runInContext(`localStorage.setItem(MOVE_KEY, JSON.stringify({ n: '', s: 'ABCDEFGHJKLMNPQRSTUV', at: 1 }));
    GUEST = false; ME = { userId: 'u1' }; CARD = blankCard(); ROUTE = { view: 'none' };
    api = async action => { if (action === 'claimOld') throw new Error('舊站連線失敗，請稍後重試'); throw new Error('should not save'); };`, ctx);
  await vm.runInContext('autoMigrate()', ctx);
  assert.ok(vm.runInContext('getMove()', ctx), 'move data must be kept');
  assert.match(vm.runInContext('_toasts.join("|")', ctx), /搬家資料已保留/);
});
