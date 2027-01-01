// 總管理後台離線回歸：避開 EasyList 的 ##.ad-tabs / ##.ad-card 等廣告外觀篩選
// 實際呼叫前端 HTML 產生函式，檢查後台元素不再使用 ad- 開頭的 class/id，且新 class 都有 CSS。
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appScript = html.match(/<script>\n(const i18n[\s\S]*)<\/script>/)[1].replace(/\nmain\(\);\s*$/, '\n');
const styleText = html.match(/<style>([\s\S]*?)<\/style>/)[1];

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

function fakeUsage() {
  const ts = Date.UTC(2027, 0, 2, 3, 4, 5);
  const uid = 'U' + crypto.createHash('md5').update('cosmetic-user').digest('hex');
  const series = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 11, 4 + i));
    return { d: d.toISOString().slice(0, 10), users: i % 4, fresh: i % 7 === 0 ? 1 : 0, logins: i };
  });
  const events = [
    { t: ts, id: uid, name: '王小明', kind: 'login', how: 'liff', dev: null, city: null, country: 'TW' },
    { t: ts + 1000, id: uid, name: '王小明', kind: 'open', how: null, dev: 'iPhone', city: 'Taichung', country: 'TW' },
  ];
  return {
    kpi: { users: 5, bound: 4, a1: 2, a7: 3, a30: 4, new7: 1, logins7: 9, listers: 3, cardUsers: 2, oldClaimed: 1, push: 1, tracked: events.length },
    series,
    hours: Array.from({ length: 24 }, (_, i) => i % 3),
    devs: { iPhone: 3, Android: 2 },
    hows: { liff: 4, iab: 1 },
    countries: { TW: 4, US: 1 },
    geo: [
      { lon: 120.7, lat: 24.1, users: 2, n: 5, country: 'TW', city: 'Taichung', dev: null },
      { lon: -117.9, lat: 33.8, users: 1, n: 2, country: 'US', city: 'Anaheim', dev: 'desktop' },
    ],
    users: [
      { id: uid, name: '王小明', last: ts, first: ts - 864e5, card: 2, listed: 1, joined: 1, created: 0, old: false, push: '06:30', dev: 'iPhone', city: 'Taichung', country: 'TW', logins: 3, opens: 2, activeDays: 2 },
      { id: uid + '2', name: '只有登入', last: null, first: null, card: 0, listed: 0, joined: 0, created: 0, old: false, push: null, dev: null, city: null, country: null, logins: null, opens: null, activeDays: 0 },
    ],
    events,
  };
}

const fakeWorld = {
  world: { w: 100, h: 50, d: 'M0 0h100v50H0z' },
  taiwan: { w: 50, h: 80, d: 'M0 0h50v80H0z', proj: { scale: 10, translate: [25, 40] }, bbox: [[119, 21], [122, 25]] },
};

function attrsOf(markup) {
  const classes = new Set(), ids = new Set();
  for (const tag of markup.match(/<[a-zA-Z][^>]*>/g) || []) {
    const cm = tag.match(/\bclass="([^"]*)"/);
    if (cm) cm[1].split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
    const im = tag.match(/\bid="([^"]*)"/);
    if (im) ids.add(im[1]);
  }
  return { classes, ids };
}

test('admin backend HTML uses manage- instead of ad- and renders tabs, charts, stats, users, map, log', () => {
  const ctx = frontend();
  const U = fakeUsage();
  const json = JSON.stringify(U);

  const tabs = vm.runInContext('adminTabsHtml()', ctx);
  for (const tab of ['dash', 'map', 'users', 'log', 'walls']) assert.ok(tabs.includes(`data-at="${tab}"`), tab);
  assert.ok(tabs.includes('role="tablist"'));
  // 保留原本翻譯 key（畫面文字仍正常）
  assert.ok(tabs.includes('儀表板') && tabs.includes('地圖') && tabs.includes('使用者') && tabs.includes('登入紀錄') && tabs.includes('代禱牆與設定'));

  const dash = vm.runInContext(`dashHtml(${json})`, ctx);
  for (const tone of ['users', 'active', 'prayer', 'remind']) assert.ok(dash.includes(`mgmt-sec mgmt-tone-${tone}`), tone);
  assert.ok(dash.includes('mgmt-trend') && dash.includes('mgmt-trend-line'), 'trend');
  const dashSections = dash.match(/<div\b[^>]*\bclass="[^"]*\bmanage-card\b[^"]*"/g) || [];
  assert.equal(dashSections.length, 5, '儀表板要有 5 個圖表區塊');
  assert.equal((dash.match(/class="mgmt-tile"/g) || []).length, 11, 'tiles');
  for (const key of ['adDaily', 'adHours', 'adDevices', 'adHows', 'adCountries']) {
    assert.ok(vm.runInContext(`t(${JSON.stringify(key)})`, ctx).length > 0, key);
  }
  assert.ok(dash.includes('<svg class="chart"'));
  assert.ok(dash.includes('使用者總數'));

  const users = vm.runInContext(`usersHtml(${json})`, ctx);
  assert.ok(users.includes('manage-tools'));
  assert.ok(users.includes('manage-users'));
  assert.ok(users.includes('class="manage-user'));
  assert.ok(users.includes('王小明'));
  assert.ok(users.includes('只有登入'));
  assert.ok(users.includes('顯示 2 / 2 人'));

  const log = vm.runInContext(`logHtml(${json})`, ctx);
  assert.ok(log.includes('manage-log'));
  assert.ok(log.includes('王小明'));
  assert.ok(log.includes('登入'));

  const mapLoading = vm.runInContext(`WORLD = null; mapHtml(${json})`, ctx);
  assert.ok(mapLoading.includes('id="manage-map"'));

  const map = vm.runInContext(`WORLD = ${JSON.stringify(fakeWorld)}; mapHtml(${json})`, ctx);
  const mapSections = map.match(/<div\b[^>]*\bclass="[^"]*\bmanage-card\b[^"]*"/g) || [];
  assert.equal(mapSections.length, 5, 'map sections');
  const choro = vm.runInContext(`WCOUNTRIES = { viewBox: '0 0 960 460', dots: [], countries: [{ code: 'TW', d: 'M0 0h1v1z' }, { code: 'US', d: 'M1 1h1v1z' }] }; mapHtml(${json})`, ctx);
  assert.ok(choro.includes('mgmt-choro') && choro.includes('mgmt-heat-'));
  assert.ok(choro.includes('mgmt-flag'), 'TW svg flag');
  assert.ok(choro.includes('mgmt-rank-row'));
  assert.ok(map.includes('geo-map'));
  assert.ok(map.includes('台中'));

  const all = [tabs, dash, users, log, mapLoading, map, choro].join('\n');
  const { classes, ids } = attrsOf(all);
  assert.equal(classes.has('ad-tabs'), false, '不可使用 EasyList 封鎖的 ad-tabs');
  assert.equal(classes.has('ad-card'), false, '不可使用 EasyList 封鎖的 ad-card');
  for (const c of classes) assert.equal(c.startsWith('ad-'), false, `後台 class 不可用 ad- 前綴：${c}`);
  for (const id of ids) assert.equal(id.startsWith('ad-'), false, `後台 id 不可用 ad- 前綴：${id}`);

  // 後台用到的 manage- class 都要有對應 CSS
  const manageClasses = [...classes].filter(c => c.startsWith('manage-'));
  assert.ok(manageClasses.includes('manage-tabs'));
  assert.ok(manageClasses.includes('manage-card'));
  assert.ok(all.includes('mgmt-tile'));
  assert.ok(manageClasses.includes('manage-tools'));
  assert.ok(manageClasses.includes('manage-users'));
  assert.ok(manageClasses.includes('manage-user'));
  assert.ok(manageClasses.includes('manage-log'));
  for (const c of ['manage-tabs', 'manage-card', 'manage-tools', 'manage-user', 'manage-log']) {
    assert.ok(manageClasses.includes(c), c);
    assert.ok(new RegExp(`\\.${c}(?![\\w-])`).test(styleText), `缺少 .${c} 的 CSS`);
  }
  // 後台主要 id 也已改為 manage-
  for (const id of ['manage-pane', 'manage-map', 'manage-refresh']) {
    assert.ok(html.includes(`id="${id}"`) || html.includes(`'${id}'`), id);
  }
  assert.equal(/\.ad-(?:tabs|card|kpi|log|map|pane|refresh|tools|user|users)\b/.test(styleText), false);
});

// v1.25.0：套用 EasyList／EasyPrivacy／uBlock 的外觀篩選規則，確認後台各分頁的區塊不會被藏起來
const FILTER_DIR = process.env.LPW_FILTER_DIR || '/workspace/lpw-admin-user-names/filters';
test('admin redesign markup avoids ad-like names and EasyList cosmetic selectors', () => {
  const ctx = frontend();
  const U = fakeUsage();
  U.users[0].country = 'TW'; U.users[1].country = 'US';
  const json = JSON.stringify(U);
  vm.runInContext(`WORLD = ${JSON.stringify(fakeWorld)}; WCOUNTRIES = { viewBox: '0 0 960 460', dots: [], countries: [{ code: 'TW', d: 'M0 0h1v1z' }] };`, ctx);
  const parts = { tabs: 'adminTabsHtml()', dash: `dashHtml(${json})`, map: `mapHtml(${json})`, users: `usersHtml(${json})`, log: `logHtml(${json})` };
  const htmls = Object.fromEntries(Object.entries(parts).map(([k, e]) => [k, vm.runInContext(e, ctx)]));
  assert.equal((htmls.tabs.match(/class="mgmt-nav-grp /g) || []).length, 3, '分頁要分成 3 類');
  assert.ok(htmls.users.includes('mgmt-tone-people') && htmls.log.includes('mgmt-tone-people'));
  assert.ok(htmls.users.includes('data-uo='), '查看名字按鈕要保留');
  const { classes, ids } = attrsOf(Object.values(htmls).join('\n'));
  const bad = /^(ad|ads|adv|advert|adsense|banner|sponsor|promo)([-_]|$)|(^|[-_])(ads|advert|banner|sponsor)([-_]|$)/i;
  for (const c of classes) assert.equal(bad.test(c), false, `class 可能被廣告攔截：${c}`);
  for (const id of ids) assert.equal(bad.test(id), false, `id 可能被廣告攔截：${id}`);
  let files = [];
  try { files = fs.readdirSync(FILTER_DIR).filter(f => f.endsWith('.txt')).map(f => path.join(FILTER_DIR, f)); } catch (e) {}
  if (!files.length) return;
  const sels = new Set();
  for (const f of files) for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const i = line.indexOf('##');
    if (i < 0 || line.includes('#@#')) continue;
    const dom = line.slice(0, i), sel = line.slice(i + 2);
    if (sel.startsWith('+js') || sel.startsWith('^')) continue;
    if (!dom || dom.split(',').includes('praywall.pages.dev') || (dom.startsWith('~') && !dom.includes('praywall.pages.dev'))) sels.add(sel);
  }
  const hits = [];
  for (const sel of sels) {
    const m = sel.match(/^[.#][A-Za-z_][\w-]*/);
    if (!m) continue;
    const name = m[0].slice(1);
    if (sel[0] === '.' ? classes.has(name) : ids.has(name)) hits.push(sel);
  }
  assert.deepEqual(hits, [], '後台 class/id 命中廣告攔截規則');
  assert.ok(sels.size > 1000, '篩選清單應該有載入');
});
