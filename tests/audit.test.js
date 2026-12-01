const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');

const plain = v => JSON.parse(JSON.stringify(v));

/* ================= 1. Backend (Code.gs) tests ================= */
const code = fs.readFileSync('Code.gs', 'utf8');
const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);
vm.runInContext(`withLock = fn => fn(); findWall = () => ({row: []}); canManage = () => false; memberOf = () => ({row: null});`, ctx);
for (const fn of ['removeName', 'removeNames', 'editName']) {
  const args = fn === 'removeName' ? "'missing'" : fn === 'removeNames' ? '[]' : "'missing', '新名字', '排'";
  assert.throws(
    () => vm.runInContext(`${fn}({userId:'outsider'}, 'wall', ${args})`, ctx),
    /加入/,
  );
}
assert.equal(vm.runInContext("sheetText('=1+1')", ctx), "'=1+1");
assert.equal(vm.runInContext("sheetText('+name')", ctx), "'+name");
assert.equal(vm.runInContext("sheetText('normal')", ctx), 'normal');
console.log('audit tests passed');

vm.runInContext(`let stored = blankCard(); readCard = () => stored; writeCard = (user, card) => { stored = card; };`, ctx);
const base = vm.runInContext('JSON.stringify(blankCard())', ctx);
ctx.base = base;
vm.runInContext(`const changed = blankCard(); changed.days[0].names.push('甲'); saveCard({userId:'u'}, changed, base);`, ctx);
assert.throws(() => vm.runInContext(`saveCard({userId:'u'}, blankCard(), base)`, ctx), /其他地方變更/);
assert.throws(() => vm.runInContext(`saveCard({userId:'u'}, blankCard())`, ctx), /其他地方變更/);
assert.equal(vm.runInContext(`stored.days[0].names[0]`, ctx), '甲');
console.log('card conflict tests passed');

/* ================= 2. Frontend (index.html) behavioral tests ================= */
const html = fs.readFileSync('index.html', 'utf8');
const scriptMatch = html.match(/<script>([\s\S]*)<\/script>/);
assert.ok(scriptMatch, 'index.html inline script not found');
const appScript = scriptMatch[1].replace(/\nmain\(\);\s*$/, '\n');

function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed).map(([k, v]) => [k, String(v)]));
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    _keys() { return [...map.keys()]; },
  };
}

function makeEl() {
  return {
    innerHTML: '',
    textContent: '',
    value: '',
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getBoundingClientRect() { return { left: 0, top: 0, bottom: 0, width: 0, height: 0 }; },
    scrollIntoView() {},
    addEventListener() {},
    querySelectorAll() { return []; },
    querySelector() { return null; },
    remove() {},
  };
}

function bootFrontend({ localStorage: ls = makeStorage(), sessionStorage: ss = makeStorage(), search = '', hash = '' } = {}) {
  const toasts = [];
  const domById = { app: makeEl(), toast: makeEl(), panel: makeEl(), help: makeEl() };
  const doc = {
    title: '',
    documentElement: { dataset: {}, style: { setProperty() {}, removeProperty() {} }, setAttribute() {} },
    body: { insertAdjacentHTML() {} },
    head: { appendChild() {} },
    getElementById(id) { return domById[id] || null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement() { return makeEl(); },
    addEventListener() {},
  };
  const win = {
    console,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: fn => fn(),
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    crypto: { getRandomValues: arr => crypto.randomFillSync(arr) },
    localStorage: ls,
    sessionStorage: ss,
    location: { origin: 'https://praywall.pages.dev', pathname: '/', search, hash, href: 'https://praywall.pages.dev/' + search + hash, protocol: 'https:', replace() {} },
    history: { replaceState() {} },
    navigator: { userAgent: 'Mozilla/5.0', onLine: true, standalone: false },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    document: doc,
    addEventListener() {},
    removeEventListener() {},
    scrollTo() {},
    scrollY: 0,
    innerHeight: 800,
    fetch: async () => ({ ok: false, json: async () => ({ ok: false }) }),
    _toasts: toasts,
  };
  win.window = win;
  const fctx = vm.createContext(win);
  vm.runInContext(appScript, fctx);
  vm.runInContext(`toast = m => { _toasts.push(String(m)); };`, fctx);
  return { fctx, ls, ss, toasts };
}

(async () => {
  /* --- Test A: Legacy unscoped private keys are cleaned on startup --- */
  const lsLegacy = makeStorage({
    'pw.c.card': '{"days":[]}',
    'pw.c.wall.W1': '{"id":"W1"}',
    'pw.guest.card': '{"days":[{"cat":"家人","names":["舊未登入名字"]},{"cat":"親戚","names":[]},{"cat":"好友","names":[]},{"cat":"同事(學)","names":[]},{"cat":"鄰居","names":[]},{"cat":"聖徒","names":[]},{"cat":"馬路","names":[]}]}',
    'pw.move': '{"n":"abc","s":""}',
    'pw.moved': '["abc"]',
    'pw.draft': '{"title":"舊草稿"}',
    'pw.marks.2026-12-1': '{"0":["舊標記"]}',
    'pw.mode': 'dark',
  });
  bootFrontend({ localStorage: lsLegacy });
  assert.equal(lsLegacy.getItem('pw.c.card'), null);
  assert.equal(lsLegacy.getItem('pw.c.wall.W1'), null);
  assert.equal(lsLegacy.getItem('pw.guest.card'), null);
  assert.equal(lsLegacy.getItem('pw.move'), null);
  assert.equal(lsLegacy.getItem('pw.moved'), null);
  assert.equal(lsLegacy.getItem('pw.draft'), null);
  assert.equal(lsLegacy.getItem('pw.marks.2026-12-1'), null);
  assert.equal(lsLegacy.getItem('pw.mode'), 'dark', 'non-private UI preference should remain');
  console.log('legacy cleanup tests passed');

  /* --- Test B (Item 2): Conflict persists unsaved edits per user & card, survives reload, clears on save --- */
  const sharedLS = makeStorage();
  const tab1 = bootFrontend({ localStorage: sharedLS });
  vm.runInContext(`
    GUEST = false;
    ME = { userId: 'U_alice', displayName: 'Alice', isAdmin: false };
    CARD = blankCard();
    CARD.days[0].names.push('伺服器原名');
    CARD_VERSION = JSON.stringify(CARD);
    api = async (action, data) => {
      if (action === 'saveCard') throw new Error('代禱卡已在其他地方變更，請重新載入後再合併你的修改');
      throw new Error('unexpected ' + action);
    };
  `, tab1.fctx);

  const okConflict = await vm.runInContext(`(async () => {
    const edited = JSON.parse(JSON.stringify(CARD));
    edited.days[0].names.push('未儲存新名字');
    return await persistCard(edited, '已儲存');
  })()`, tab1.fctx);
  assert.equal(okConflict, false, 'conflict save should return false');

  const aliceDraftKey = vm.runInContext(`cardDraftKey('U_alice', 'main')`, tab1.fctx);
  const bobDraftKey = vm.runInContext(`cardDraftKey('U_bob', 'main')`, tab1.fctx);
  const aliceCard2Key = vm.runInContext(`cardDraftKey('U_alice', 'card2')`, tab1.fctx);
  assert.ok(aliceDraftKey && aliceDraftKey !== bobDraftKey, 'draft keys must be isolated per user');
  assert.ok(aliceDraftKey !== aliceCard2Key, 'draft keys must be isolated per card');
  assert.ok(!aliceDraftKey.includes('U_alice'), 'raw userId should not be exposed in localStorage key');
  assert.ok(sharedLS.getItem(aliceDraftKey), 'unsaved conflict edit must be persisted to localStorage');

  // Simulate full reload (new VM & fresh sessionStorage, same localStorage) as Alice
  const reloadAlice = bootFrontend({ localStorage: sharedLS });
  const recoveredNames = vm.runInContext(`(() => {
    GUEST = false;
    ME = { userId: 'U_alice', displayName: 'Alice', isAdmin: false };
    CARD = blankCard();
    CARD.days[0].names.push('伺服器原名', '別台裝置新增');
    CARD_VERSION = JSON.stringify(CARD);
    applyAccountContext(ME.userId);
    return CARD_CONFLICT ? CARD_CONFLICT.card.days[0].names : null;
  })()`, reloadAlice.fctx);
  assert.deepEqual(plain(recoveredNames), ['伺服器原名', '未儲存新名字'], 'Alice must recover unsaved edits after reload');
  const conflictHtml = vm.runInContext(`cardConflictNote()`, reloadAlice.fctx);
  assert.match(conflictHtml, /draft-merge/);
  assert.match(conflictHtml, /draft-apply/);

  // Simulate another user (Bob) logging in on the same shared browser: must NOT see Alice's draft
  const reloadBob = bootFrontend({ localStorage: sharedLS });
  const bobDraft = vm.runInContext(`(() => {
    GUEST = false;
    ME = { userId: 'U_bob', displayName: 'Bob', isAdmin: false };
    CARD = blankCard();
    CARD_VERSION = JSON.stringify(CARD);
    applyAccountContext(ME.userId);
    return CARD_CONFLICT;
  })()`, reloadBob.fctx);
  assert.equal(bobDraft, null, 'Bob must never see Alice conflict draft');

  // Alice merges and saves successfully -> draft must be cleared from localStorage
  const savedAfterMerge = await vm.runInContext(`(async () => {
    let serverCard = JSON.parse(JSON.stringify(CARD));
    api = async (action, data) => {
      if (action === 'saveCard') {
        if (data.cardVersion !== JSON.stringify(serverCard)) throw new Error('version mismatch');
        serverCard = data.card;
        return { ok: true, card: serverCard, cardVersion: JSON.stringify(serverCard) };
      }
      throw new Error('unexpected ' + action);
    };
    const merged = mergeCard(CARD, CARD_CONFLICT.card);
    return await persistCard(merged.card, '已合併');
  })()`, reloadAlice.fctx);
  assert.equal(savedAfterMerge, true);
  assert.equal(sharedLS.getItem(aliceDraftKey), null, 'conflict draft must be cleared after successful save');
  assert.equal(vm.runInContext(`CARD_CONFLICT`, reloadAlice.fctx), null);
  assert.deepEqual(plain(vm.runInContext(`CARD.days[0].names`, reloadAlice.fctx)), ['伺服器原名', '別台裝置新增', '未儲存新名字']);

  // Serialized saves: when 1st save fails, 2nd queued save also fails and persists the newest snapshot
  const queuedTab = bootFrontend({ localStorage: sharedLS });
  await vm.runInContext(`(async () => {
    GUEST = false;
    ME = { userId: 'U_alice', displayName: 'Alice', isAdmin: false };
    CARD = blankCard();
    CARD_VERSION = JSON.stringify(CARD);
    api = async () => { throw new Error('代禱卡已在其他地方變更，請重新載入後再合併你的修改'); };
    const c1 = blankCard(); c1.days[0].names.push('第一次修改');
    const c2 = blankCard(); c2.days[0].names.push('第一次修改', '第二次最新修改');
    const [r1, r2] = await Promise.all([persistCard(c1), persistCard(c2)]);
    if (r1 || r2) throw new Error('both queued saves should fail after conflict');
  })()`, queuedTab.fctx);
  const newestDraft = plain(vm.runInContext(`loadCardDraft('U_alice', 'main')`, queuedTab.fctx));
  assert.deepEqual(newestDraft.card.days[0].names, ['第一次修改', '第二次最新修改']);
  vm.runInContext(`clearCardDraft('U_alice', 'main')`, queuedTab.fctx);
  assert.equal(sharedLS.getItem(aliceDraftKey), null);
  console.log('item 2 persistent conflict draft tests passed');

  /* --- Test C (Item 5): Guest local data isolation & no cross-account mixing --- */
  const sharedLS2 = makeStorage();
  const guestSS = makeStorage();
  const guestTab = bootFrontend({ localStorage: sharedLS2, sessionStorage: guestSS });
  await vm.runInContext(`(async () => {
    GUEST = true;
    await guestFlow();
    const c = blankCardLocal();
    c.days[0].names.push('未登入私人名字');
    await persistCard(c);
    MARKS = { 0: ['未登入私人名字'] };
    saveMarks();
  })()`, guestTab.fctx);

  // Guest data must NOT be written into shared localStorage
  assert.equal(sharedLS2.getItem('pw.guest.card'), null);
  assert.ok(!sharedLS2._keys().some(k => k.startsWith('pw.guest.') || k.startsWith('pw.marks.')), 'guest mode data must not pollute shared localStorage');

  // Another user (Bob) opens a new tab on the same browser and logs in -> must NOT inherit guest data
  const bobNewTab = bootFrontend({ localStorage: sharedLS2, sessionStorage: makeStorage() });
  await vm.runInContext(`(async () => {
    GUEST = false;
    ME = { userId: 'U_bob', displayName: 'Bob', isAdmin: false };
    CARD = blankCard();
    CARD_VERSION = JSON.stringify(CARD);
    applyAccountContext(ME.userId);
    await autoMigrate();
  })()`, bobNewTab.fctx);
  assert.deepEqual(plain(vm.runInContext(`CARD.days[0].names`, bobNewTab.fctx)), [], 'Bob must not receive guest card names');
  assert.equal(vm.runInContext(`PENDING_IMPORT`, bobNewTab.fctx), null);
  assert.deepEqual(plain(vm.runInContext(`MARKS`, bobNewTab.fctx)), {});

  // Even in the SAME tab, logging in WITHOUT clicking login from guest mode must NOT mix guest names
  const uninitiatedLoginTab = bootFrontend({ localStorage: sharedLS2, sessionStorage: guestSS });
  await vm.runInContext(`(async () => {
    GUEST = false;
    ME = { userId: 'U_bob', displayName: 'Bob', isAdmin: false };
    CARD = blankCard();
    CARD_VERSION = JSON.stringify(CARD);
    applyAccountContext(ME.userId);
    await autoMigrate();
  })()`, uninitiatedLoginTab.fctx);
  assert.deepEqual(plain(vm.runInContext(`CARD.days[0].names`, uninitiatedLoginTab.fctx)), [], 'logging in without guest login intent must not merge guest names');
  assert.equal(vm.runInContext(`PENDING_IMPORT`, uninitiatedLoginTab.fctx), null);

  // Guest explicitly initiates login in same tab -> asks confirmation via PENDING_IMPORT, NEVER silently merges
  const guestSS2 = makeStorage();
  const claimTab = bootFrontend({ localStorage: sharedLS2, sessionStorage: guestSS2 });
  await vm.runInContext(`(async () => {
    GUEST = true;
    await guestFlow();
    const c = blankCardLocal();
    c.days[0].names.push('本人登入前名單');
    await persistCard(c);
    // Simulate loginNow setting GUEST_CLAIM_KEY
    const sid = getGuestSid(false);
    sessionStorage.setItem(GUEST_CLAIM_KEY, sid);
  })()`, claimTab.fctx);
  const afterLoginTab = bootFrontend({ localStorage: sharedLS2, sessionStorage: guestSS2 });
  await vm.runInContext(`(async () => {
    GUEST = false;
    ME = { userId: 'U_alice', displayName: 'Alice', isAdmin: false };
    CARD = blankCard();
    CARD_VERSION = JSON.stringify(CARD);
    applyAccountContext(ME.userId);
    await autoMigrate();
  })()`, afterLoginTab.fctx);
  assert.deepEqual(plain(vm.runInContext(`CARD.days[0].names`, afterLoginTab.fctx)), [], 'guest card must not be silently merged before user confirms');
  assert.equal(vm.runInContext(`PENDING_FROM`, afterLoginTab.fctx), 'guest');
  assert.deepEqual(plain(vm.runInContext(`PENDING_IMPORT.days[0].names`, afterLoginTab.fctx)), ['本人登入前名單']);

  /* --- Test D (Item 5): Account isolation for marks, wall drafts, move history, and deleteMyData --- */
  const sharedLS3 = makeStorage();
  const sameTabSS = makeStorage();
  const acctTab = bootFrontend({ localStorage: sharedLS3, sessionStorage: sameTabSS });

  // Alice logs in and saves marks, wall draft, conflict draft, and pending move
  vm.runInContext(`
    GUEST = false;
    ME = { userId: 'U_alice', displayName: 'Alice', isAdmin: false };
    CARD = blankCard();
    CARD_VERSION = JSON.stringify(CARD);
    applyAccountContext(ME.userId);
    MARKS = { 0: ['愛麗絲家人'] };
    saveMarks();
    draft.title = '愛麗絲代禱牆草稿';
    saveDraft();
    saveCardDraft('U_alice', CARD);
    sessionStorage.setItem(MOVE_KEY, JSON.stringify({ n: 'dummy', s: '', at: Date.now() }));
  `, acctTab.fctx);

  // Switch to Bob in the SAME tab -> Alice's marks, draft, conflict draft, and tab move must not leak
  vm.runInContext(`
    ME = { userId: 'U_bob', displayName: 'Bob', isAdmin: false };
    CARD = blankCard();
    CARD_VERSION = JSON.stringify(CARD);
    applyAccountContext(ME.userId);
  `, acctTab.fctx);
  assert.deepEqual(plain(vm.runInContext(`MARKS`, acctTab.fctx)), {}, 'Bob must not see Alice marks');
  assert.equal(vm.runInContext(`draft.title`, acctTab.fctx), '', 'Bob must not see Alice wall draft');
  assert.equal(vm.runInContext(`CARD_CONFLICT`, acctTab.fctx), null, 'Bob must not see Alice conflict draft');
  assert.equal(vm.runInContext(`getMove()`, acctTab.fctx), null, 'account switch must clear previous tab move data');

  // Bob saves Bob's own marks and wall draft
  vm.runInContext(`
    MARKS = { 1: ['鮑伯親戚'] };
    saveMarks();
    draft.title = '鮑伯草稿';
    saveDraft();
    saveCardDraft('U_bob', CARD);
  `, acctTab.fctx);

  // Alice deletes Alice's local data -> Alice's keys removed, Bob's keys preserved
  vm.runInContext(`clearAccountLocalData('U_alice');`, acctTab.fctx);
  assert.equal(vm.runInContext(`loadCardDraft('U_alice')`, acctTab.fctx), null);
  assert.ok(vm.runInContext(`loadCardDraft('U_bob')`, acctTab.fctx), 'deleting Alice data must not wipe Bob scoped data');
  vm.runInContext(`loadMarks('U_bob'); loadWallDraft('U_bob');`, acctTab.fctx);
  assert.deepEqual(plain(vm.runInContext(`MARKS`, acctTab.fctx)), { 1: ['鮑伯親戚'] });
  assert.equal(vm.runInContext(`draft.title`, acctTab.fctx), '鮑伯草稿');

  // Verify imp-ok guards against failed persistCard before clearing PENDING_IMPORT
  assert.match(html, /if \(!saved\) \{ renderCard\(\); return; \}/);
  console.log('item 5 account and guest isolation tests passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
