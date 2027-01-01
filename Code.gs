/**
 * 我的代禱卡．小區代禱牆 — Google Apps Script 後端
 * 貼到 Google 試算表的「擴充功能 → Apps Script」。第一次（或更新程式後）執行一次 setup()，再部署新版本。
 */

const CONFIG = {
  CHANNEL_ID: '2012412693', // LINE Developers → LINE Login channel → Basic settings 的 Channel ID
};

const SH = { WALLS: '代禱牆', NAMES: '代禱名單', PUBLISHERS: '發布者', CARDS: '代禱卡', JOINED: '參與紀錄' };

const HEADERS = {
  '代禱牆': ['代禱牆代碼', '標題', '標語', '經文', '說明', '排', '允許新增排', '色調', '開放', '建立者', '建立時間'],
  '代禱名單': ['紀錄代碼', '時間', '代禱牆代碼', '排', '名字', '填寫者', '填寫者 userId'],
  '發布者': ['LINE userId', '名稱', '備註'],
  '代禱卡': ['LINE userId', 'LINE名稱', '名單', '更新時間'],
  '參與紀錄': ['LINE userId', '代禱牆代碼', '最後開啟', '加入時間', 'LINE名稱', '角色'],
};

// 欄位位置（從 0 開始）
const W = { ID: 0, TITLE: 1, TAG: 2, VERSE: 3, DESC: 4, GROUPS: 5, ALLOW: 6, THEME: 7, OPEN: 8, CREATOR: 9, CREATED: 10 };
const N = { ID: 0, TIME: 1, WALL: 2, GROUP: 3, NAME: 4, BY: 5, UID: 6 };

const THEMES = ['pom', 'olive', 'leaf', 'sky', 'plum', 'amber', 'teal', 'navy', 'rose', 'earth'];
const LIMITS = { GROUPS: 40, GROUP_LEN: 20, NAME_LEN: 20, PER_SUBMIT: 30, TITLE: 40, TAG: 16, VERSE: 120, DESC: 300 };

/** 建立工作表並補齊標題列；更新程式後再執行一次也安全 */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(HEADERS).forEach(name => {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const h = HEADERS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  ss.getSheetByName(SH.NAMES).getRange('E:E').setNumberFormat('@'); // 名字一律當文字
  sessionSheet();
  oldSheet();
  const first = ss.getSheetByName('工作表1') || ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
}

function doGet() {
  return json({ ok: true, msg: '代禱牆後端運作中' });
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    // 不用先登入的：查網頁登入是否可用、用 LINE Login 的授權碼換通行證
    if (req.action === 'loginConfig') return json({ ok: true, webLogin: !!channelSecret() });
    if (req.action === 'lineCode') return json({ ok: true, ...webLoginExchange(req.code, req.redirectUri, req.handoff) });
    if (req.action === 'handoff') return json({ ok: true, ...takeHandoff(req.id) });
    if (req.action === 'diag') return json({ ok: true, ...logDiag(req) });
    MEMO = ['boot', 'wall', 'listWalls', 'getCard', 'adminOverview', 'myData', 'me'].indexOf(req.action) >= 0 ? {} : null;
    // 有平台自己的通行證就用通行證（60 天有效），否則向 LINE 驗證 ID token
    // 用舊同步碼接回名單可以不登入（和舊站一樣，知道 20 碼同步碼才讀得到那一份）
    const guest = req.action === 'claimOld' && !req.session && !req.idToken;
    const user = guest ? { userId: '', displayName: '未登入' } : req.session && req.action !== 'session' ? userFromSession(req.session) : verifyIdToken(req.idToken);
    const own = () => requireOwner(user, req.wallId); // 代禱牆建立者或管理員
    const viaIdToken = !guest && !(req.session && req.action !== 'session') && req.action !== 'session';
    switch (req.action) {
      case 'session':     out = { ok: true, ...createSession(user) }; break;
      case 'putHandoff':  // 在 LINE 裏替剛才的瀏覽器／主畫面 App 寄放通行證（10 分鐘內領走，領一次就沒了）
        if (guest || !HANDOFF_RE.test(String(req.id || ''))) throw new Error('代碼不正確');
        CacheService.getScriptCache().put('ho_' + req.id, JSON.stringify(createSession(user)), 600);
        out = { ok: true }; break;
      case 'logout':      deleteSession(req.session); out = { ok: true }; break;
      case 'boot':        out = { ok: true, me: { userId: user.userId, displayName: user.displayName, isAdmin: isPublisher(user.userId) }, created: listWalls(user), ...getCard(user) }; break; // 首頁一次拿齊：created＝我建立的，walls＝我參與的
      case 'me':          out = { ok: true, userId: user.userId, displayName: user.displayName, isAdmin: isPublisher(user.userId) }; break;
      case 'wall':        out = { ok: true, ...openWall(user, req.wallId) }; break;
      case 'joinWall':    out = { ok: true, wall: joinWall(user, req.wallId) }; break;
      case 'leaveWall':   out = { ok: true, ...leaveWall(user, req.wallId) }; break;
      case 'removeMembers': own(); out = { ok: true, wall: removeMembers(user, req.wallId, req.keys) }; break;
      case 'setMemberRole': own(); out = { ok: true, wall: setMemberRole(user, req.wallId, req.key, req.role) }; break;
      case 'addNames':    out = { ok: true, ...addNames(user, req.wallId, req.group, req.names, req.cardDay) }; break;
      case 'getCard':     out = { ok: true, ...getCard(user) }; break;
      case 'saveCard':    out = { ok: true, ...saveCard(user, req.card, req.base) }; break;
      case 'removeName':  out = { ok: true, wall: removeName(user, req.wallId, req.entryId) }; break;
      case 'createWall':  out = { ok: true, wall: createWall(user, req.wall || {}) }; break;
      case 'listWalls':   out = { ok: true, walls: listWalls(user) }; break;
      case 'updateWall':  own(); out = { ok: true, wall: updateWall(req.wallId, req.wall || {}, user) }; break;
      case 'setOpen':     own(); out = { ok: true, wall: setOpen(req.wallId, !!req.open, user) }; break;
      case 'deleteWall':  requireDeleter(user, req.wallId); out = { ok: true, removed: deleteWall(req.wallId) }; break;
      case 'deleteWalls': out = { ok: true, ...deleteWalls(user, req.wallIds) }; break;
      case 'setOpenMany': out = { ok: true, ...setOpenMany(user, req.wallIds, !!req.open) }; break;
      case 'removeNames': out = { ok: true, wall: removeNames(user, req.wallId, req.entryIds) }; break;
      case 'editName':    out = { ok: true, wall: editName(user, req.wallId, req.entryId, req.name, req.group) }; break;
      case 'moveNames':   own(); out = { ok: true, wall: moveNames(user, req.wallId, req.entryIds, req.group) }; break;
      case 'setSecret':   requirePublisher(user); out = { ok: true, ...setChannelSecret(req.secret) }; break;
      case 'adminOverview': requirePublisher(user); out = { ok: true, ...adminOverview(user) }; break;
      case 'adminUsage':  requirePublisher(user); out = { ok: true, ...adminUsage() }; break;
      case 'ping':        out = { ok: true, ...logVisit(user, req) }; break;
      case 'adminUser':   requirePublisher(user); out = { ok: true, ...adminUser(req.uid) }; break;
      case 'pushStatus':  out = { ok: true, ...pushStatus(user, req.endpoint) }; break;
      case 'pushSubscribe': out = { ok: true, ...pushSubscribe(user, req) }; break;
      case 'pushSettings': out = { ok: true, ...pushSettings(user, req) }; break;
      case 'pushTest':    out = { ok: true, ...pushTest(user, req.endpoint) }; break;
      case 'claimOld':    out = { ok: true, ...claimOld(user, req.code) }; break;
      case 'importOld':   requirePublisher(user); out = { ok: true, ...importOld(req.lists) }; break;
      case 'myData':      out = { ok: true, ...myData(user) }; break;
      case 'deleteMyData': out = { ok: true, ...deleteMyData(user) }; break;
      default: throw new Error('未知的動作');
    }
    // 用 LINE 身分（ID token）登入的第一個請求：順便發平台通行證，前端不用再多跑一趟「session」
    if (viaIdToken && out && out.ok && user && user.userId) { try { out.newSession = createSession(user); } catch (e) {} }
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return json(out);
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 平台通行證：登入一次，60 天內不用再登入 ----------
   通行證存在隱藏的「登入」工作表，只有試算表擁有者看得到。 */
const SESSION_SHEET = '登入';
const SESSION_DAYS = 60;

function sessionSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SESSION_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SESSION_SHEET);
    sh.appendRow(['通行證', 'LINE userId', 'LINE名稱', '到期', '建立']);
    sh.setFrozenRows(1);
    sh.hideSheet();
  }
  return sh;
}

function createSession(user) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const now = new Date(), exp = new Date(now.getTime() + SESSION_DAYS * 864e5);
  withLock(() => {
    const sh = sessionSheet();
    const data = sh.getDataRange().getValues();
    for (let i = data.length - 1; i >= 1; i--) if (data[i][3] instanceof Date && data[i][3] < now) sh.deleteRow(i + 1); // 順手清掉過期的
    sh.appendRow([token, user.userId, sheetText(user.displayName), exp, now]);
  });
  cacheSession(token, { userId: user.userId, displayName: user.displayName, exp: exp.getTime() });
  return { token, expires: exp.getTime() };
}
/* 通行證放快取（最多 6 小時），每次請求不必再讀整張「登入」工作表 */
function cacheSession(token, v) { try { CacheService.getScriptCache().put('ss_' + token, JSON.stringify(v), 21600); } catch (e) {} }

function userFromSession(token) {
  token = String(token || '');
  try {
    const hit = CacheService.getScriptCache().get('ss_' + token);
    if (hit) { const v = JSON.parse(hit); if (v.exp > Date.now()) return { userId: v.userId, displayName: v.displayName }; }
  } catch (e) {}
  const data = sessionSheet().getDataRange().getValues();
  const now = new Date();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === token && data[i][3] instanceof Date && data[i][3] > now) {
      cacheSession(token, { userId: String(data[i][1]), displayName: String(data[i][2]), exp: data[i][3].getTime() });
      return { userId: String(data[i][1]), displayName: String(data[i][2]) };
    }
  }
  throw new Error('SESSION_EXPIRED');
}

function deleteSession(token) {
  if (!token) return;
  try { CacheService.getScriptCache().remove('ss_' + token); } catch (e) {}
  withLock(() => {
    const sh = sessionSheet(), data = sh.getDataRange().getValues();
    for (let i = data.length - 1; i >= 1; i--) if (data[i][0] === token) sh.deleteRow(i + 1);
  });
}

/** 向 LINE 驗證 ID token，防止有人偽造身分 */
function verifyIdToken(idToken) {
  if (!idToken) throw new Error('缺少登入資訊，請在 LINE 中重新開啟');
  const res = UrlFetchApp.fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'post',
    payload: { id_token: idToken, client_id: CONFIG.CHANNEL_ID },
    muteHttpExceptions: true,
  });
  const d = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) {
    const m = d.error_description || '驗證失敗';
    throw new Error(/expired/i.test(m) ? 'TOKEN_EXPIRED' : 'LINE 身分驗證失敗：' + m);
  }
  return { userId: d.sub, displayName: d.name || '' };
}

/* ---------- 工具 ---------- */
function sheet(name) { return SpreadsheetApp.getActive().getSheetByName(name); }
/* 唯讀的動作開啟 MEMO：同一次請求裡，同一張工作表只讀一次（省下大部分時間） */
let MEMO = null;
function rows(name) {
  if (MEMO && MEMO[name]) return MEMO[name];
  const sh = sheet(name); if (!sh) return [];
  const v = sh.getDataRange().getValues(); v.shift();
  if (MEMO) MEMO[name] = v;
  return v;
}
function tz() { return Session.getScriptTimeZone(); }
function isTrue(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function fmt(d, pattern) { return d instanceof Date ? Utilities.formatDate(d, tz(), pattern || 'yyyy/MM/dd HH:mm') : String(d || ''); }
function parseJson(s, fallback) { try { return JSON.parse(s); } catch (e) { return fallback; } }
function clip(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
function clipText(v, n) { return String(v == null ? '' : v).replace(/\r/g, '').trim().slice(0, n); }
/** 寫進試算表的使用者文字：開頭是 = + - @ 的前面加 '，不讓別人寫進公式 */
function sheetText(v) { const s = String(v == null ? '' : v); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function newId(prefix) { return prefix + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- 權限 ---------- */
function isPublisher(uid) { return rows(SH.PUBLISHERS).some(r => String(r[0]).trim() === uid); }
function creatorOf(row) { const m = /\((U[0-9a-f]+)\)\s*$/.exec(String(row[W.CREATOR] || '')); return m ? m[1] : ''; }
function canManage(user, row) { return !!row && (creatorOf(row) === user.userId || isPublisher(user.userId) || memberOf(user.userId, String(row[W.ID])).role === 'admin'); }
/** 刪除整面代禱牆：只有建立者或管理員（協助管理可以管名單、改設定，但不能刪整面牆；跟前端只對建立者顯示刪除鈕一致） */
function canDelete(user, row) { return !!row && (creatorOf(row) === user.userId || isPublisher(user.userId)); }
function requireDeleter(user, wallId) {
  if (!canDelete(user, findWall(wallId).row)) throw new Error('只有建立這面代禱牆的人可以刪除');
}
function requireOwner(user, wallId) {
  const row = findWall(wallId).row;
  if (!canManage(user, row)) throw new Error('只有建立這面代禱牆的人可以管理');
}

/* ---------- 代禱牆 ---------- */
function findWall(id) {
  const sh = sheet(SH.WALLS), data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) if (String(data[i][W.ID]) === String(id)) return { sh, index: i + 1, row: data[i] };
  throw new Error('找不到這面代禱牆，可能已經被刪除');
}

function cleanTheme(v) { v = String(v || '').trim(); return THEMES.indexOf(v) >= 0 ? v : 'pom'; }

/** 排的清單：可以是文字，或 { name, from }（from＝改名前的名字） */
function cleanGroups(list) {
  const seen = {}, out = [];
  (Array.isArray(list) ? list : []).forEach(g => {
    const name = clip(typeof g === 'string' ? g : g && g.name, LIMITS.GROUP_LEN);
    if (!name || seen[name]) return;
    seen[name] = 1;
    out.push({ name, from: typeof g === 'object' && g && g.from ? clip(g.from, 60) : '' });
  });
  return out.slice(0, LIMITS.GROUPS);
}

function cleanWallInput(w) {
  const title = clip(w.title, LIMITS.TITLE);
  if (!title) throw new Error('請填寫代禱牆名稱');
  const groups = cleanGroups(w.groups);
  if (!groups.length && !isTrue(w.allowAdd)) throw new Error('請至少設定一個排，或開放成員自行新增排');
  return {
    title,
    tag: clip(w.tag, LIMITS.TAG),
    verse: clip(w.verse, LIMITS.VERSE),
    desc: clipText(w.desc, LIMITS.DESC),
    groups,
    allowAdd: isTrue(w.allowAdd),
    theme: cleanTheme(w.theme),
  };
}

function rowToWall(r) {
  return {
    id: String(r[W.ID]), title: String(r[W.TITLE]), tag: String(r[W.TAG] || ''), verse: String(r[W.VERSE] || ''),
    desc: String(r[W.DESC] || ''), groups: parseJson(r[W.GROUPS], []) || [], allowAdd: isTrue(r[W.ALLOW]),
    theme: cleanTheme(r[W.THEME]), open: r[W.OPEN] === '' ? true : isTrue(r[W.OPEN]),
    creator: String(r[W.CREATOR] || '').replace(/\s*\(U[0-9a-f]+\)\s*$/, ''), created: fmt(r[W.CREATED]),
  };
}

function namesOf(wallId) { return rows(SH.NAMES).filter(r => String(r[N.WALL]) === String(wallId)); }

/** 代禱牆畫面要的全部資料：各排名單、統計、自己填的可以刪 */
function buildView(row, user, nameRows) {
  const w = rowToWall(row);
  const manage = user ? canManage(user, row) : false;
  const byGroup = {};
  (nameRows || namesOf(w.id)).forEach(r => {
    const g = String(r[N.GROUP]);
    const e = { id: String(r[N.ID]), name: String(r[N.NAME]), mine: !!user && String(r[N.UID]) === user.userId };
    if (manage) { e.by = String(r[N.BY] || ''); e.time = fmt(r[N.TIME], 'M/d HH:mm'); } // 後台才看得到是誰填的
    (byGroup[g] = byGroup[g] || []).push(e);
  });
  const order = w.groups.slice();
  Object.keys(byGroup).forEach(g => { if (order.indexOf(g) < 0) order.push(g); }); // 舊資料或被移除的排仍顯示
  w.list = order.map(g => ({ name: g, names: byGroup[g] || [] }));
  w.total = w.list.reduce((s, g) => s + g.names.length, 0);
  w.filled = w.list.filter(g => g.names.length).length;
  w.unfilled = w.list.length - w.filled;
  w.canManage = manage;
  w.isCreator = !!user && creatorOf(row) === user.userId;
  if (manage) {
    w.members = membersOf(w.id).map(m => ({ key: m.uid, name: m.name, joined: m.joined, last: m.last, role: m.uid === creatorOf(row) ? 'owner' : m.role }));
    if (!w.members.some(m => m.key === creatorOf(row))) w.members.unshift({ key: creatorOf(row), name: w.creator, joined: w.created, last: '', role: 'owner' });
  }
  return w;
}

function wallView(id, user) { return buildView(findWall(id).row, user); }

function createWall(user, input) {
  const w = cleanWallInput(input);
  const id = newId('W');
  withLock(() => sheet(SH.WALLS).appendRow([id, sheetText(w.title), sheetText(w.tag), sheetText(w.verse), sheetText(w.desc), JSON.stringify(w.groups.map(g => g.name)), w.allowAdd, w.theme, true,
    sheetText(`${user.displayName} (${user.userId})`), new Date()]));
  return wallView(id, user);
}

function updateWall(id, input, user) {
  const w = cleanWallInput(input);
  return withLock(() => {
    const f = findWall(id);
    const names = w.groups.map(g => g.name);
    // 改名：把原本那個排的名單一起搬過去；從清單移除的排，名單一起刪除
    const renames = {};
    w.groups.forEach(g => { if (g.from && g.from !== g.name) renames[g.from] = g.name; });
    const nsh = sheet(SH.NAMES), data = nsh.getDataRange().getValues();
    for (let i = data.length - 1; i >= 1; i--) {
      if (String(data[i][N.WALL]) !== String(id)) continue;
      const g = String(data[i][N.GROUP]);
      if (renames[g]) nsh.getRange(i + 1, N.GROUP + 1).setValue(sheetText(renames[g]));
      else if (names.indexOf(g) < 0) nsh.deleteRow(i + 1);
    }
    f.sh.getRange(f.index, W.TITLE + 1, 1, 8).setValues([[sheetText(w.title), sheetText(w.tag), sheetText(w.verse), sheetText(w.desc), JSON.stringify(names), w.allowAdd, w.theme, f.row[W.OPEN] === '' ? true : f.row[W.OPEN]]]);
    return wallView(id, user);
  });
}

function setOpen(id, open, user) {
  const f = findWall(id);
  f.sh.getRange(f.index, W.OPEN + 1).setValue(open);
  return wallView(id, user);
}

function deleteWall(id) {
  return withLock(() => {
    const f = findWall(id);
    const nsh = sheet(SH.NAMES), data = nsh.getDataRange().getValues();
    let removed = 0;
    for (let i = data.length - 1; i >= 1; i--) if (String(data[i][N.WALL]) === String(id)) { nsh.deleteRow(i + 1); removed++; }
    f.sh.deleteRow(f.index);
    const js = joinedSheet(), jd = js.getDataRange().getValues();
    for (let i = jd.length - 1; i >= 1; i--) if (String(jd[i][1]) === String(id)) js.deleteRow(i + 1);
    JOINED_MEMO = null;
    return removed;
  });
}

/** 自己建立的代禱牆（管理員看得到全部），新的在前面 */
function listWalls(user) {
  const admin = isPublisher(user.userId);
  const all = rows(SH.NAMES);
  return rows(SH.WALLS)
    .filter(r => r[W.ID] && (admin || creatorOf(r) === user.userId || memberOf(user.userId, String(r[W.ID])).role === 'admin'))
    .map(r => {
      const v = buildView(r, user, all.filter(n => String(n[N.WALL]) === String(r[W.ID])));
      v.mine = creatorOf(r) === user.userId;
      return v;
    })
    .reverse();
}

/* ---------- 成員填名單 ---------- */
function cleanNames(list) {
  const arr = Array.isArray(list) ? list : String(list || '').split(/[\n,，、;；]+/);
  const seen = {}, out = [];
  arr.forEach(n => { n = clip(n, LIMITS.NAME_LEN); if (n && !seen[n]) { seen[n] = 1; out.push(n); } });
  return out;
}

function addNames(user, wallId, group, list, cardDay) {
  group = clip(group, LIMITS.GROUP_LEN);
  if (!group) throw new Error('請先選擇你的排');
  const names = cleanNames(list);
  if (!names.length) throw new Error('請填入至少一位福音朋友的名字');
  if (names.length > LIMITS.PER_SUBMIT) throw new Error(`一次最多填 ${LIMITS.PER_SUBMIT} 位，請分次送出`);
  return withLock(() => {
    const f = findWall(wallId);
    const w = rowToWall(f.row);
    if (!w.open) throw new Error('這面代禱牆已經停止填寫');
    if (!canManage(user, f.row) && !memberOf(user.userId, wallId).row) throw new Error('請先加入這面代禱牆');
    if (w.groups.indexOf(group) < 0) {
      if (!w.allowAdd) throw new Error('沒有這個排，請從清單中選擇');
      if (w.groups.length >= LIMITS.GROUPS) throw new Error('排的數量已達上限');
      w.groups.push(group);
      f.sh.getRange(f.index, W.GROUPS + 1).setValue(JSON.stringify(w.groups));
      f.row[W.GROUPS] = JSON.stringify(w.groups);
    }
    const existing = namesOf(wallId).filter(r => String(r[N.GROUP]) === group).map(r => String(r[N.NAME]));
    const added = names.filter(n => existing.indexOf(n) < 0);
    const skipped = names.filter(n => existing.indexOf(n) >= 0);
    if (added.length) {
      const now = new Date(), by = user.displayName || '';
      const sh = sheet(SH.NAMES);
      sh.getRange(sh.getLastRow() + 1, 1, added.length, 7)
        .setValues(added.map(n => [newId('N'), now, wallId, sheetText(group), sheetText(n), sheetText(by), user.userId]));
    }
    const res = { wall: buildView(f.row, user), group, added, skipped };
    // 同時加入自己的個人代禱卡（選了哪一天就放在那一天）
    if (cardDay !== undefined && cardDay !== null && cardDay !== '' && +cardDay >= 0 && +cardDay <= 6) res.cardAdded = mergeIntoCard(user, +cardDay, names);
    return res;
  });
}

function removeName(user, wallId, entryId) {
  return withLock(() => {
    const f = findWall(wallId);
    if (!canManage(user, f.row) && !memberOf(user.userId, wallId).row) throw new Error('請先加入這面代禱牆');   // 已退出或被移除的人不能再改這面牆
    const nsh = sheet(SH.NAMES), data = nsh.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][N.ID]) !== String(entryId) || String(data[i][N.WALL]) !== String(wallId)) continue;
      if (String(data[i][N.UID]) !== user.userId && !canManage(user, f.row)) throw new Error('只能刪除自己填的名字');
      nsh.deleteRow(i + 1);
      break;
    }
    return buildView(f.row, user);
  });
}

/* ---------- 我的個人資料 ---------- */
function myData(user) {
  const titles = {};
  rows(SH.WALLS).forEach(r => { titles[String(r[W.ID])] = String(r[W.TITLE]); });
  const entries = rows(SH.NAMES).filter(r => String(r[N.UID]) === user.userId)
    .map(r => ({ wall: titles[String(r[N.WALL])] || '（已刪除）', group: String(r[N.GROUP]), name: String(r[N.NAME]), time: fmt(r[N.TIME], 'yyyy/MM/dd') }));
  const walls = rows(SH.WALLS).filter(r => creatorOf(r) === user.userId).map(r => String(r[W.TITLE]));
  const card = readCard(user.userId);
  const cardCount = card ? card.days.reduce((s, d) => s + d.names.length, 0) : 0;
  const vsh = SpreadsheetApp.getActive().getSheetByName(VISIT.SHEET);
  const visits = vsh ? vsh.getDataRange().getValues().slice(1).filter(r => String(r[1]) === user.userId).length : 0;
  const reminders = pushRows().filter(r => String(r[0]) === user.userId).length;
  return { displayName: user.displayName, entries, walls, cardCount, visits, reminders };
}

function deleteMyData(user) {
  return withLock(() => {
    const nsh = sheet(SH.NAMES), data = nsh.getDataRange().getValues();
    let entries = 0;
    for (let i = data.length - 1; i >= 1; i--) if (String(data[i][N.UID]) === user.userId) { nsh.deleteRow(i + 1); entries++; }
    [SH.CARDS, SH.JOINED].forEach(name => {
      const sh = sheet(name); if (!sh) return;
      const d = sh.getDataRange().getValues();
      for (let i = d.length - 1; i >= 1; i--) if (String(d[i][0]) === user.userId) sh.deleteRow(i + 1);
    });
    const ssh = sessionSheet(), sd = ssh.getDataRange().getValues();
    for (let i = sd.length - 1; i >= 1; i--) if (String(sd[i][1]) === user.userId) { try { CacheService.getScriptCache().remove('ss_' + sd[i][0]); } catch (e) {} ssh.deleteRow(i + 1); }
    const lsh = SpreadsheetApp.getActive().getSheetByName(VISIT.SHEET);   // 登入紀錄
    if (lsh) { const ld = lsh.getDataRange().getValues(); for (let i = ld.length - 1; i >= 1; i--) if (String(ld[i][1]) === user.userId) lsh.deleteRow(i + 1); }
    const psh = SpreadsheetApp.getActive().getSheetByName(PUSH.SHEET);   // 禱告提醒
    if (psh) { const pd = psh.getDataRange().getValues(); for (let i = pd.length - 1; i >= 1; i--) if (String(pd[i][0]) === user.userId) psh.deleteRow(i + 1); }
    const osh = SpreadsheetApp.getActive().getSheetByName(OLD.SHEET); // 舊代禱卡：只清掉「接回者」紀錄，舊名單本身屬於同步碼持有人
    if (osh && osh.getLastRow() > 1) {
      const o = osh.getRange(2, 6, osh.getLastRow() - 1, 2).getValues();
      o.forEach((r, i) => { if (String(r[0]).indexOf('(' + user.userId + ')') >= 0) osh.getRange(i + 2, 6, 1, 2).setValues([['', '']]); });
    }
    return { entries };
  });
}

/* ---------- 個人代禱卡（每週七天、每天一個類別） ---------- */
const CARD_CATS = ['家人', '親戚', '好友', '同事(學)', '鄰居', '聖徒', '馬路'];
const CARD_MAX = 60; // 每天最多幾個名字

function cardSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SH.CARDS);
  if (!sh) { sh = ss.insertSheet(SH.CARDS); sh.appendRow(HEADERS[SH.CARDS]); sh.setFrozenRows(1); }
  return sh;
}
function blankCard() { return { days: CARD_CATS.map(cat => ({ cat, names: [] })) }; }
function cleanCard(c) {
  const out = blankCard();
  const days = c && Array.isArray(c.days) ? c.days : [];
  for (let i = 0; i < 7; i++) {
    const d = days[i] || {};
    out.days[i].cat = clip(d.cat, 8) || CARD_CATS[i];
    const seen = {};
    out.days[i].names = (Array.isArray(d.names) ? d.names : []).map(n => clip(n, LIMITS.NAME_LEN)).filter(n => n && !seen[n] && (seen[n] = 1)).slice(0, CARD_MAX);
  }
  return out;
}
function findCardRow(uid) {
  const sh = cardSheet(), data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) if (String(data[i][0]) === uid) return { sh, index: i + 1, row: data[i] };
  return { sh, index: 0, row: null };
}
function readCard(uid) { const f = findCardRow(uid); return f.row ? cleanCard(parseJson(f.row[2], null)) : null; }
function writeCard(user, card) {
  const f = findCardRow(user.userId), vals = [user.userId, sheetText(user.displayName || ''), JSON.stringify(card), new Date()];
  if (f.index) f.sh.getRange(f.index, 1, 1, 4).setValues([vals]); else f.sh.appendRow(vals);
}
function mergeIntoCard(user, day, names) {
  const card = readCard(user.userId) || blankCard();
  const list = card.days[day].names, added = [];
  names.forEach(n => { if (list.indexOf(n) < 0 && list.length < CARD_MAX) { list.push(n); added.push(n); } });
  if (added.length) writeCard(user, card);
  return { day, cat: card.days[day].cat, added };
}

/** 個人代禱卡＋我參與的代禱牆＋哪些名字已經放在代禱牆上 */
function getCard(user) {
  const card = readCard(user.userId) || blankCard();
  const titles = {}, wallRows = {};
  rows(SH.WALLS).forEach(r => { titles[String(r[W.ID])] = String(r[W.TITLE]); wallRows[String(r[W.ID])] = r; });
  const all = rows(SH.NAMES);
  const onWall = {};
  all.forEach(r => {
    if (String(r[N.UID]) !== user.userId) return;
    const wid = String(r[N.WALL]); if (!titles[wid]) return;
    const n = String(r[N.NAME]);
    (onWall[n] = onWall[n] || []).indexOf(titles[wid]) < 0 && onWall[n].push(titles[wid]);
  });
  const joined = joinedRows().slice(1).filter(r => String(r[0]) === user.userId).sort((a, b) => (b[2] || 0) - (a[2] || 0)).map(r => String(r[1]));
  const walls = joined.filter(id => wallRows[id]).slice(0, 30).map(id => {
    const v = buildView(wallRows[id], user, all.filter(n => String(n[N.WALL]) === id));
    v.mine = creatorOf(wallRows[id]) === user.userId;
    return v;
  });
  return { card, onWall, walls };
}

/* 存代禱卡。前端會一起送「改之前的樣子」（base）：只套用這次真的改了的部分，
   同一個人在另一支手機（或從代禱牆勾「加到代禱卡」）剛加的名字不會被舊畫面蓋掉 */
function saveCard(user, input, base) {
  const mine = cleanCard(input);
  if (!base) { withLock(() => writeCard(user, mine)); return { card: mine }; }
  const b = cleanCard(base);
  let card;
  withLock(() => {
    const cur = readCard(user.userId) || blankCard();
    card = mergeCardEdit(cur, b, mine);
    writeCard(user, card);
  });
  return { card };
}
function mergeCardEdit(cur, base, mine) {
  const out = blankCard();
  for (let i = 0; i < 7; i++) {
    const c = cur.days[i], b = base.days[i], m = mine.days[i];
    const same = b.cat === m.cat && b.names.join('\u0001') === m.names.join('\u0001');
    if (same) { out.days[i] = { cat: c.cat, names: c.names.slice() }; continue; }   // 這一天沒改：用最新的
    const bs = new Set(b.names), cs = new Set(c.names), ms = new Set(m.names);
    const removedByMe = new Set(b.names.filter(n => !ms.has(n)));
    const names = m.names.filter(n => !(bs.has(n) && !cs.has(n)))                    // 我沒動、但別處刪掉的 → 照別處
      .concat(c.names.filter(n => !ms.has(n) && !removedByMe.has(n)));               // 別處新加的 → 保留
    out.days[i] = { cat: m.cat !== b.cat ? m.cat : c.cat, names: names.slice(0, CARD_MAX) };
  }
  return out;
}

/* ---------- 代禱牆成員：只有建立者、總管理者和按「加入」的人看得到名單 ----------
   「參與紀錄」工作表：LINE userId、代禱牆代碼、最後開啟、加入時間、LINE名稱、角色（member／admin＝協助管理） */
let JOINED_MEMO = null;
function joinedSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SH.JOINED);
  if (!sh) { sh = ss.insertSheet(SH.JOINED); sh.setFrozenRows(1); }
  const h = HEADERS[SH.JOINED];
  if (sh.getLastColumn() < h.length) sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
  return sh;
}
function joinedRows() { return JOINED_MEMO || (JOINED_MEMO = joinedSheet().getDataRange().getValues()); }
function memberOf(uid, wallId) {
  const data = joinedRows();
  for (let i = 1; i < data.length; i++) if (String(data[i][0]) === uid && String(data[i][1]) === String(wallId)) return { index: i + 1, row: data[i], role: String(data[i][5] || 'member') };
  return { index: 0, row: null, role: '' };
}
function membersOf(wallId) {
  return joinedRows().slice(1).filter(r => String(r[1]) === String(wallId))
    .map(r => ({ uid: String(r[0]), name: String(r[4] || ''), joined: fmt(r[3] || r[2], 'yyyy/M/d'), last: fmt(r[2], 'M/d HH:mm'), role: String(r[5] || 'member') }));
}
function touchMember(user, wallId) {
  try {
    const m = memberOf(user.userId, wallId); if (!m.index) return;
    // 寫入試算表很慢：30 分鐘內打開過就不再更新「最後開啟」
    const last = m.row[2] instanceof Date ? m.row[2].getTime() : 0;
    if (Date.now() - last < 30 * 60e3 && (!user.displayName || String(m.row[4] || '') === user.displayName)) return;
    joinedSheet().getRange(m.index, 3).setValue(new Date());
    if (user.displayName && String(m.row[4] || '') !== user.displayName) joinedSheet().getRange(m.index, 5).setValue(sheetText(user.displayName));
  } catch (e) {}
}
/** 公開預覽：只有名稱、經文、各排人數，不含任何名字 */
function previewOf(row) {
  const w = buildView(row, null);
  w.list = w.list.map(g => ({ name: g.name, names: [], count: g.names.length }));
  w.preview = true;
  w.memberCount = membersOf(w.id).length;
  return w;
}
function openWall(user, wallId) {
  const f = findWall(wallId);
  if (canManage(user, f.row) || memberOf(user.userId, wallId).row) { touchMember(user, wallId); return { wall: buildView(f.row, user), joined: true }; }
  return { wall: previewOf(f.row), joined: false };
}
function joinWall(user, wallId) {
  return withLock(() => {
    const f = findWall(wallId);
    JOINED_MEMO = null;
    if (!memberOf(user.userId, wallId).row) { joinedSheet().appendRow([user.userId, wallId, new Date(), new Date(), sheetText(user.displayName || ''), 'member']); JOINED_MEMO = null; }
    return buildView(f.row, user);
  });
}
function leaveWall(user, wallId) {
  return withLock(() => {
    JOINED_MEMO = null;
    const m = memberOf(user.userId, wallId);
    if (m.index) joinedSheet().deleteRow(m.index);
    JOINED_MEMO = null;
    return { left: !!m.index };
  });
}
/** 後台：移除成員（不能移除建立者；協助管理的人不能移除其他協助管理者） */
function removeMembers(user, wallId, keys) {
  const set = {}; (Array.isArray(keys) ? keys : []).forEach(k => { set[String(k)] = 1; });
  return withLock(() => {
    const f = findWall(wallId), owner = creatorOf(f.row), boss = owner === user.userId || isPublisher(user.userId);
    const sh = joinedSheet(), data = sh.getDataRange().getValues();
    for (let i = data.length - 1; i >= 1; i--) {
      const uid = String(data[i][0]);
      if (String(data[i][1]) !== String(wallId) || !set[uid] || uid === owner) continue;
      if (!boss && String(data[i][5]) === 'admin') continue;
      sh.deleteRow(i + 1);
    }
    JOINED_MEMO = null;
    return buildView(f.row, user);
  });
}
/** 後台：設定角色（member 一般成員／admin 協助管理）；只有建立者或總管理者可以 */
function setMemberRole(user, wallId, key, role) {
  return withLock(() => {
    const f = findWall(wallId);
    if (creatorOf(f.row) !== user.userId && !isPublisher(user.userId)) throw new Error('只有建立者可以設定協助管理');
    JOINED_MEMO = null;
    const m = memberOf(String(key), wallId);
    if (!m.index) throw new Error('這個人已經不是成員');
    joinedSheet().getRange(m.index, 6).setValue(role === 'admin' ? 'admin' : 'member');
    JOINED_MEMO = null;
    return buildView(f.row, user);
  });
}

/* ---------- 後台：建立者管理自己的代禱牆；總管理者（「發布者」工作表）管理全部 ---------- */
function requirePublisher(user) { if (!isPublisher(user.userId)) throw new Error('只有總管理者可以使用這個功能'); }

function deleteWalls(user, ids) {
  ids = (Array.isArray(ids) ? ids : []).map(String);
  const done = [], skipped = [];
  ids.forEach(id => {
    try { const row = findWall(id).row; if (!canDelete(user, row)) { skipped.push(id); return; } deleteWall(id); done.push(id); }
    catch (e) { skipped.push(id); }
  });
  return { deleted: done, skipped };
}

function setOpenMany(user, ids, open) {
  const done = [];
  (Array.isArray(ids) ? ids : []).map(String).forEach(id => {
    try { const f = findWall(id); if (canManage(user, f.row)) { f.sh.getRange(f.index, W.OPEN + 1).setValue(open); done.push(id); } } catch (e) {}
  });
  return { updated: done, open };
}

/** 一次刪除好幾個名字：建立者／總管理者可刪全部，一般人只能刪自己填的 */
function removeNames(user, wallId, entryIds) {
  const set = {}; (Array.isArray(entryIds) ? entryIds : []).forEach(id => { set[String(id)] = 1; });
  return withLock(() => {
    const f = findWall(wallId), manage = canManage(user, f.row);
    if (!manage && !memberOf(user.userId, wallId).row) throw new Error('請先加入這面代禱牆');
    const nsh = sheet(SH.NAMES), data = nsh.getDataRange().getValues();
    for (let i = data.length - 1; i >= 1; i--) {
      if (!set[String(data[i][N.ID])] || String(data[i][N.WALL]) !== String(wallId)) continue;
      if (!manage && String(data[i][N.UID]) !== user.userId) continue;
      nsh.deleteRow(i + 1);
    }
    return buildView(f.row, user);
  });
}

/** 修改一個名字（也可以換到別的排）：建立者／總管理者，或填寫者本人 */
function editName(user, wallId, entryId, name, group) {
  name = clip(name, LIMITS.NAME_LEN);
  if (!name) throw new Error('名字不能空白');
  return withLock(() => {
    const f = findWall(wallId), w = rowToWall(f.row), manage = canManage(user, f.row);
    if (!manage && !memberOf(user.userId, wallId).row) throw new Error('請先加入這面代禱牆');
    const nsh = sheet(SH.NAMES), data = nsh.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][N.ID]) !== String(entryId) || String(data[i][N.WALL]) !== String(wallId)) continue;
      if (!manage && String(data[i][N.UID]) !== user.userId) throw new Error('只能修改自己填的名字');
      let g = clip(group, LIMITS.GROUP_LEN) || String(data[i][N.GROUP]);
      if (w.groups.indexOf(g) < 0 && g !== String(data[i][N.GROUP])) {
        if (!manage && !w.allowAdd) throw new Error('沒有這個排');
        w.groups.push(g); f.sh.getRange(f.index, W.GROUPS + 1).setValue(JSON.stringify(w.groups)); f.row[W.GROUPS] = JSON.stringify(w.groups);
      }
      nsh.getRange(i + 1, N.GROUP + 1, 1, 2).setValues([[sheetText(g), sheetText(name)]]);
      return buildView(f.row, user);
    }
    throw new Error('找不到這個名字，可能已經被刪除');
  });
}

/** 把好幾個名字移到另一個排（建立者／總管理者） */
function moveNames(user, wallId, entryIds, group) {
  group = clip(group, LIMITS.GROUP_LEN);
  if (!group) throw new Error('請選擇要移到哪一個排');
  const set = {}; (Array.isArray(entryIds) ? entryIds : []).forEach(id => { set[String(id)] = 1; });
  return withLock(() => {
    const f = findWall(wallId), w = rowToWall(f.row);
    if (w.groups.indexOf(group) < 0) { w.groups.push(group); f.sh.getRange(f.index, W.GROUPS + 1).setValue(JSON.stringify(w.groups)); f.row[W.GROUPS] = JSON.stringify(w.groups); }
    const nsh = sheet(SH.NAMES), data = nsh.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) if (set[String(data[i][N.ID])] && String(data[i][N.WALL]) === String(wallId)) nsh.getRange(i + 1, N.GROUP + 1).setValue(sheetText(group));
    return buildView(f.row, user);
  });
}

/** 總管理後台：全部代禱牆＋整體統計（個人代禱卡只算人數，不看內容） */
function adminOverview(user) {
  const names = rows(SH.NAMES), uids = {};
  names.forEach(r => { uids[String(r[N.UID])] = 1; });
  const cs = sheet(SH.CARDS), cards = cs ? rows(SH.CARDS) : [];
  let cardNames = 0;
  cards.forEach(r => { const c = parseJson(r[2], null); if (c && c.days) c.days.forEach(d => { cardNames += (d.names || []).length; }); });
  const walls = rows(SH.WALLS).filter(r => r[W.ID]).map(r => {
    const v = buildView(r, user, names.filter(n => String(n[N.WALL]) === String(r[W.ID])));
    v.mine = creatorOf(r) === user.userId;
    v.memberCount = membersOf(String(r[W.ID])).length;
    v.fillers = Object.keys(names.filter(n => String(n[N.WALL]) === String(r[W.ID])).reduce((o, n) => (o[String(n[N.UID])] = 1, o), {})).length;
    return v;
  }).reverse();
  return { walls, stats: { walls: walls.length, open: walls.filter(w => w.open).length, names: names.length, fillers: Object.keys(uids).length, cardUsers: cards.length, cardNames }, old: oldStats() };
}

/* ---------- 舊站「金香壇代禱卡」搬家 ----------
   舊站名單存在 Firebase Firestore（專案 praycards-cb5d2，集合 lists），文件 id ＝ SHA-256(同步碼) 的十六進位字串。
   「舊代禱卡」工作表：舊站匯出檔（praycards-export/1）匯進來的名單，以及有人用同步碼接回時順便存下的最新版本。
   接回時先查舊站雲端（最新），查不到或舊站已關閉就用工作表裡的備份。 */
const OLD = {
  SHEET: '舊代禱卡',
  HEAD: ['同步碼雜湊', '名單', '舊站更新時間', '名字數', '來源', '接回者', '接回時間'],
  PROJECT: 'praycards-cb5d2',
  CONFIG_URL: 'https://shc5556-hsinhua.github.io/praycards/config.js',
};
function oldSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(OLD.SHEET);
  if (!sh) {
    sh = ss.insertSheet(OLD.SHEET);
    sh.getRange(1, 1, 1, OLD.HEAD.length).setValues([OLD.HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@');
  }
  return sh;
}
function normSyncCode(x) { return String(x || '').toUpperCase().replace(/[^A-Z2-9]/g, ''); }
function sha256Hex(str) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function countNames(d) { let n = 0; ((d && d.days) || []).forEach(x => (x.names || []).forEach(v => { if (String(v || '').trim()) n++; })); return n; }
function validOldData(d) { return d && Array.isArray(d.days) && d.days.length === 7; }

/** 舊站的公開 API 金鑰（就寫在舊站 config.js 裡）；第一次讀到後存在指令碼屬性 */
function oldApiKey() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('OLD_FB_KEY');
  if (key) return key;
  try {
    const t = UrlFetchApp.fetch(OLD.CONFIG_URL, { muteHttpExceptions: true }).getContentText();
    const m = /apiKey\s*:\s*["']([^"']+)/.exec(t);
    if (m) { key = m[1]; props.setProperty('OLD_FB_KEY', key); }
  } catch (e) {}
  return key || '';
}
/** 直接向舊站雲端讀一份名單（和舊站自己讀的方式一樣，用文件 id 讀單一份，不能列出全部）。
    舊站確定沒有這份回 null；連不上或讀不懂就丟錯，免得把「暫時連不上」當成「沒有名單」 */
function fetchOldLive(id) {
  const key = oldApiKey(); if (!key) throw new Error('舊站連線失敗');
  const url = 'https://firestore.googleapis.com/v1/projects/' + OLD.PROJECT + '/databases/(default)/documents/lists/' + id + '?key=' + encodeURIComponent(key);
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('舊站連線失敗');
  const f = JSON.parse(r.getContentText()).fields || {};
  const data = parseJson((f.data && f.data.stringValue) || 'null', null);
  if (!validOldData(data)) throw new Error('舊站資料無法讀取');
  return { data, updatedAt: parseInt((f.updatedAt && f.updatedAt.integerValue) || '0', 10) || 0 };
}
function findOldRow(sh, id) {
  const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues() : [];
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}

/** 用舊站同步碼接回名單：回傳舊名單，前端讓使用者確認後合併到自己的代禱卡 */
function claimOld(user, code) {
  code = normSyncCode(code);
  if (code.length !== 20) throw new Error('同步碼應該是 20 碼（英文字母和數字），請再確認一次');
  const id = sha256Hex(code);
  let live = null, liveFailed = false;
  try { live = fetchOldLive(id); } catch (e) { liveFailed = true; }
  return withLock(() => {
    const sh = oldSheet(), at = findOldRow(sh, id);
    let rec = null, prev = null;
    if (at) {
      const r = prev = sh.getRange(at, 1, 1, OLD.HEAD.length).getValues()[0];
      const data = parseJson(r[1], null);
      if (validOldData(data)) rec = { data, updatedAt: Number(r[2]) || 0 };
    }
    if (live && (!rec || live.updatedAt >= rec.updatedAt)) rec = live;
    if (!rec && liveFailed) throw new Error('舊站連線失敗，請稍後重試');   // 這裏也沒有匯出的備份：不能說「沒有」，請他稍後再試
    if (!rec) return { found: false };
    const vals = [id, JSON.stringify(rec.data), rec.updatedAt, countNames(rec.data), live ? '舊站雲端' : '匯出檔', user.userId ? sheetText((user.displayName || '') + ' (' + user.userId + ')') : '（未登入的手機）', new Date()];
    if (!user.userId && prev && String(prev[5]).trim()) { vals[5] = prev[5]; vals[6] = prev[6]; } // 未登入的接回不蓋掉已登入者的紀錄
    if (at) sh.getRange(at, 1, 1, vals.length).setValues([vals]); else sh.appendRow(vals);
    return { found: true, data: rec.data, updatedAt: rec.updatedAt, nameCount: countNames(rec.data) };
  });
}

/** 總管理者匯入舊站匯出檔（praycards-export/1 的 lists）；同一份以較新的為準，空名單略過 */
function importOld(lists) {
  if (!Array.isArray(lists)) throw new Error('匯入資料格式不對');
  return withLock(() => {
    const sh = oldSheet(), last = sh.getLastRow();
    const data = last > 1 ? sh.getRange(2, 1, last - 1, OLD.HEAD.length).getValues() : [];
    const index = {}; data.forEach((r, i) => { index[String(r[0])] = i; });
    let added = 0, updated = 0, skipped = 0;
    const append = [];
    lists.slice(0, 2000).forEach(item => {
      const id = String((item && item.id) || '').toLowerCase();
      const d = item && item.data, ts = Number(item && item.updatedAt) || 0;
      if (!/^[0-9a-f]{64}$/.test(id) || !validOldData(d) || !countNames(d)) { skipped++; return; }
      const row = [id, JSON.stringify(d), ts, countNames(d), '匯出檔', '', ''];
      if (id in index) {
        const r = data[index[id]];
        if ((Number(r[2]) || 0) >= ts) { skipped++; return; }
        row[5] = r[5]; row[6] = r[6]; data[index[id]] = row; updated++;
      } else { index[id] = -1; append.push(row); added++; }
    });
    if (updated) sh.getRange(2, 1, data.length, OLD.HEAD.length).setValues(data);
    if (append.length) sh.getRange(sh.getLastRow() + 1, 1, append.length, OLD.HEAD.length).setValues(append);
    return { added, updated, skipped, total: sh.getLastRow() - 1 };
  });
}
function oldStats() {
  const sh = SpreadsheetApp.getActive().getSheetByName(OLD.SHEET);
  if (!sh || sh.getLastRow() < 2) return { lists: 0, claimed: 0 };
  const v = sh.getRange(2, 6, sh.getLastRow() - 1, 1).getValues();
  return { lists: v.length, claimed: v.filter(r => String(r[0]).trim()).length };
}

/* ---------- 網頁版 LINE Login（不靠 LIFF） ----------
   在 LINE 內建瀏覽器裡，LIFF 的登入會出現 400 Bad Request；改用一般的 LINE Login（在 LINE 裡會自動登入）。
   授權碼要用 Channel secret 換成 ID token，secret 只存在指令碼屬性，不會傳到前端。 */
const WEB_LOGIN_REDIRECT = 'https://praywall.pages.dev/';
function channelSecret() { return PropertiesService.getScriptProperties().getProperty('LINE_CHANNEL_SECRET') || ''; }
function setChannelSecret(secret) {
  secret = String(secret || '').trim();
  if (!/^[0-9a-f]{32}$/i.test(secret)) throw new Error('Channel secret 應該是 32 個英文字母和數字，請再確認一次');
  PropertiesService.getScriptProperties().setProperty('LINE_CHANNEL_SECRET', secret);
  return { webLogin: true };
}
/* 主畫面圖示（iPhone）和 Safari 的資料是分開的：在主畫面 App 按登入，LINE 確認完會回到 Safari。
   Safari 換好通行證後先寄放在快取（10 分鐘，用主畫面 App 產生的隨機代碼當鑰匙），主畫面 App 回來時領走。 */
const HANDOFF_RE = /^[A-Za-z0-9]{20,48}$/;
function takeHandoff(id) {
  if (!HANDOFF_RE.test(String(id || ''))) return { session: null };
  const c = CacheService.getScriptCache(), v = c.get('ho_' + id);
  if (!v) return { session: null };
  c.remove('ho_' + id);
  return { session: JSON.parse(v) };
}
function webLoginExchange(code, redirectUri, handoff) {
  const secret = channelSecret();
  if (!secret) throw new Error('網頁登入還沒設定好');
  if (!code) throw new Error('缺少授權碼');
  const r = UrlFetchApp.fetch('https://api.line.me/oauth2/v2.1/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'authorization_code', code: String(code), redirect_uri: redirectUri === WEB_LOGIN_REDIRECT ? redirectUri : WEB_LOGIN_REDIRECT, client_id: CONFIG.CHANNEL_ID, client_secret: secret },
  });
  const d = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200 || !d.id_token) throw new Error('LINE 登入失敗：' + (d.error_description || d.error || r.getResponseCode()));
  const user = verifyIdToken(d.id_token);
  const session = createSession(user);
  if (handoff && HANDOFF_RE.test(String(handoff))) CacheService.getScriptCache().put('ho_' + handoff, JSON.stringify(session), 600);
  return session;
}

/* ================= 診斷紀錄（登入一直來回跳之類的狀況，前端會記一筆；只存時間、種類、瀏覽器資訊，最多 1000 筆） ================= */
function logDiag(req) {
  try {
    const ss = SpreadsheetApp.getActive();
    let sh = ss.getSheetByName('診斷');
    if (!sh) { sh = ss.insertSheet('診斷'); sh.appendRow(['時間', '種類', '位置', '次數', '網址', '瀏覽器']); sh.setFrozenRows(1); }
    const cut = v => { const x = String(v == null ? '' : v).slice(0, 300); return /^[=+\-@]/.test(x) ? "'" + x : x; };   // 不讓別人寫進公式
    sh.appendRow([new Date(), cut(req.kind).slice(0, 30), cut(req.where).slice(0, 30), Number(req.n) || 0, cut(req.url).slice(0, 150), cut(req.ua)]);
    if (sh.getLastRow() > 1001) sh.deleteRows(2, sh.getLastRow() - 1001);
  } catch (e) {}
  return {};
}

/* ================= 登入紀錄與使用情形（總管理後台） =================
   「登入紀錄」工作表（隱藏）：每次登入記一筆，之後每台裝置每天第一次打開記一筆。
   只存時間、LINE 名稱、登入方式、裝置種類，和 Cloudflare 從連線推算的大約城市（經緯度只留到小數一位，約 10 公里）。
   本人在「我的個人資料」按刪除時會一起刪掉。 */
const VISIT = { SHEET: '登入紀錄', HEAD: ['時間', 'LINE userId', 'LINE名稱', '種類', '方式', '裝置', '國家', '城市', '緯度', '經度'], MAX: 20000 };
function visitSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(VISIT.SHEET);
  if (!sh) { sh = ss.insertSheet(VISIT.SHEET); sh.appendRow(VISIT.HEAD); sh.setFrozenRows(1); sh.hideSheet(); }
  return sh;
}
function logVisit(user, req) {
  const kind = req.kind === 'login' ? 'login' : 'open';
  const dev = clip(req.dev, 30), how = clip(req.how, 20);
  const g = req.geo || {};
  const num = (v, lim) => { const n = Math.round(Number(v) * 10) / 10; return isFinite(n) && Math.abs(n) <= lim ? n : ''; };
  const day = Utilities.formatDate(new Date(), tz(), 'yyyyMMdd');
  const key = 'vz_' + user.userId.slice(1, 20) + day + kind + dev.length + how.length;
  const c = CacheService.getScriptCache();
  if (kind === 'open' && c.get(key)) return { skipped: true };   // 同一台每天只記一次
  c.put(key, '1', 21600);
  withLock(() => {
    const sh = visitSheet();
    sh.appendRow([new Date(), user.userId, sheetText(user.displayName), kind, sheetText(how), sheetText(dev), sheetText(clip(g.country, 2).toUpperCase()), sheetText(clip(g.city, 40)), num(g.lat, 90), num(g.lon, 180)]);
    const n = sh.getLastRow();
    if (n > VISIT.MAX + 500) sh.deleteRows(2, n - 1 - VISIT.MAX);   // 太多了就刪最舊的
  });
  return {};
}
function adminUsage() {
  const now = Date.now(), DAY = 864e5, ss = SpreadsheetApp.getActive();
  const dayKey = d => Utilities.formatDate(d, tz(), 'yyyy-MM-dd');
  const U = {};
  const u = (id, name) => {
    id = String(id || ''); if (!/^U[0-9a-f]{32}$/.test(id)) return null;
    if (!U[id]) U[id] = { id, name: '', first: 0, last: 0, logins: 0, opens: 0, days: {}, dev: '', how: '', country: '', city: '', card: 0, listed: 0, joined: 0, created: 0, old: false, lastOpen: 0 };
    if (name && !U[id].name) U[id].name = String(name);
    return U[id];
  };
  const seen = (x, t) => { if (!t) return; if (!x.first || t < x.first) x.first = t; if (t > x.last) x.last = t; };
  // 登入紀錄
  const vsh = ss.getSheetByName(VISIT.SHEET), visits = vsh ? vsh.getDataRange().getValues().slice(1) : [];
  const events = [], geo = {}, daily = {}, devs = {}, hows = {}, hours = new Array(24).fill(0), countries = {};
  visits.forEach(r => {
    const t = r[0] instanceof Date ? r[0].getTime() : 0, x = u(r[1], r[2]); if (!x || !t) return;
    seen(x, t);
    if (r[3] === 'login') x.logins++; else x.opens++;
    const dk = dayKey(r[0]); x.days[dk] = 1;
    if (t >= x.lastVisitT || !x.lastVisitT) { x.lastVisitT = t; x.dev = String(r[5] || x.dev); if (r[4]) x.how = String(r[4]); if (r[7] || r[6]) { x.city = String(r[7] || ''); x.country = String(r[6] || ''); } }
    if (now - t < 30 * DAY) {
      (daily[dk] = daily[dk] || { users: {}, logins: 0, opens: 0 }).users[x.id] = 1;
      if (r[3] === 'login') daily[dk].logins++; else daily[dk].opens++;
      devs[String(r[5] || '其他')] = (devs[String(r[5] || '其他')] || 0) + 1;
      if (r[3] === 'login') hows[String(r[4] || '其他')] = (hows[String(r[4] || '其他')] || 0) + 1;
      hours[Number(Utilities.formatDate(r[0], tz(), 'H'))]++;
    }
    if (r[8] !== '' && r[9] !== '' && r[8] != null) {
      const k = r[8] + ',' + r[9], gp = geo[k] = geo[k] || { lat: Number(r[8]), lon: Number(r[9]), city: String(r[7] || ''), country: String(r[6] || ''), n: 0, users: {} };
      gp.n++; gp.users[x.id] = 1;
    }
    if (r[6]) countries[String(r[6])] = (countries[String(r[6])] || 0) + 1;
  });
  visits.slice(-400).reverse().forEach(r => events.push({ t: r[0] instanceof Date ? r[0].getTime() : 0, id: String(r[1]), name: String(r[2] || ''), kind: String(r[3]), how: String(r[4] || ''), dev: String(r[5] || ''), country: String(r[6] || ''), city: String(r[7] || '') }));
  // 通行證（有登入紀錄以前的人也算得到最後登入）
  const ssh = ss.getSheetByName(SESSION_SHEET);
  if (ssh) ssh.getDataRange().getValues().slice(1).forEach(r => { const x = u(r[1], r[2]); if (!x) return; const t = r[4] instanceof Date ? r[4].getTime() : 0; seen(x, t); x.sessions = (x.sessions || 0) + 1; });
  // 代禱卡
  const csh = ss.getSheetByName(SH.CARDS);
  if (csh) csh.getDataRange().getValues().slice(1).forEach(r => { const x = u(r[0], r[1]); if (!x) return; const c = parseJson(r[2], null); x.card = c && c.days ? c.days.reduce((a, d) => a + (d.names || []).length, 0) : 0; const t = r[3] instanceof Date ? r[3].getTime() : 0; if (t > x.lastOpen) x.lastOpen = t; seen(x, t); });
  // 參與紀錄
  const jsh = ss.getSheetByName(SH.JOINED);
  if (jsh) jsh.getDataRange().getValues().slice(1).forEach(r => { const x = u(r[0], r[4]); if (!x) return; x.joined++; const t = r[2] instanceof Date ? r[2].getTime() : 0; if (t > x.lastOpen) x.lastOpen = t; seen(x, r[3] instanceof Date ? r[3].getTime() : 0); seen(x, t); });
  // 代禱名單（在牆上列名）
  rows(SH.NAMES).forEach(r => { const x = u(r[N.UID], r[N.BY]); if (!x) return; x.listed++; seen(x, r[N.TIME] instanceof Date ? r[N.TIME].getTime() : 0); });
  // 建立的代禱牆
  rows(SH.WALLS).forEach(r => { const id = creatorOf(r); const x = u(id, String(r[W.CREATOR] || '').replace(/\s*\(U[0-9a-f]+\)\s*$/, '')); if (x) x.created++; });
  // 舊站接回
  const osh = ss.getSheetByName(OLD.SHEET);
  if (osh && osh.getLastRow() > 1) osh.getRange(2, 6, osh.getLastRow() - 1, 1).getValues().forEach(r => { const m = /\((U[0-9a-f]{32})\)/.exec(String(r[0])); if (m) { const x = u(m[1], String(r[0]).replace(/\s*\(U[0-9a-f]+\)\s*$/, '')); if (x) x.old = true; } });
  // 禱告提醒
  pushRows().forEach(r => { const x = u(r[P.UID], r[P.NAME]); if (x && isTrue(r[P.ON])) { x.push = x.push || cleanTime(r[P.TIME]); } });
  const users = Object.values(U).map(x => ({ push: x.push || '', id: x.id, name: x.name || '（沒有名稱）', first: x.first, last: x.last, logins: x.logins || x.sessions || 0, opens: x.opens, activeDays: Object.keys(x.days).length, dev: x.dev, how: x.how, country: x.country, city: x.city, card: x.card, listed: x.listed, joined: x.joined, created: x.created, old: x.old, lastOpen: x.lastOpen }))
    .sort((a, b) => b.last - a.last);
  const series = [];
  for (let i = 29; i >= 0; i--) { const d = new Date(now - i * DAY), k = dayKey(d), v = daily[k]; series.push({ d: k, users: v ? Object.keys(v.users).length : 0, logins: v ? v.logins : 0, opens: v ? v.opens : 0, fresh: users.filter(x => x.first && dayKey(new Date(x.first)) === k).length }); }
  const active = days => users.filter(x => x.last && now - x.last < days * DAY).length;
  return {
    users, events,
    geo: Object.values(geo).map(g => ({ lat: g.lat, lon: g.lon, city: g.city, country: g.country, n: g.n, users: Object.keys(g.users).length })),
    series, devs, hows, hours, countries,
    kpi: { users: users.length, bound: users.filter(x => x.card || x.joined || x.listed || x.created).length, a1: active(1), a7: active(7), a30: active(30), new7: users.filter(x => x.first && now - x.first < 7 * DAY).length, logins7: visits.filter(r => r[3] === 'login' && r[0] instanceof Date && now - r[0].getTime() < 7 * DAY).length, listers: users.filter(x => x.listed).length, cardUsers: users.filter(x => x.card).length, oldClaimed: users.filter(x => x.old).length, tracked: visits.length, push: users.filter(x => x.push).length },
  };
}

/* ---------- 總管理：點開某位使用者，看他在各代禱牆列的名字和個人代禱卡 ----------
   只有總管理者可以使用（doPost 的 requirePublisher）；個人代禱卡只有本人和總管理者看得到，一般使用者看不到。
   這裏只讀取該 uid 的資料，不新增欄位，也不回傳同步碼、通行證或舊站資料。 */
function adminUser(uid) {
  uid = String(uid || ''); if (!/^U[0-9a-f]{32}$/.test(uid)) throw new Error('找不到這位使用者');
  const walls = {}; rows(SH.WALLS).forEach(r => { walls[String(r[W.ID])] = r; });
  const title = id => walls[id] ? String(walls[id][W.TITLE]) : '（已刪除的代禱牆）';
  const statusOf = id => {
    const r = walls[id];
    if (!r) return 'deleted';
    return (r[W.OPEN] === '' ? true : isTrue(r[W.OPEN])) ? 'open' : 'closed';
  };
  const mine = rows(SH.NAMES).filter(r => String(r[N.UID]) === uid);
  const onWall = {};
  mine.forEach(r => { onWall[String(r[N.NAME])] = 1; });
  const byWall = {};
  mine.forEach(r => {
    const id = String(r[N.WALL]), status = statusOf(id);
    const w = byWall[id] = byWall[id] || { id, title: title(id), exists: !!walls[id], status, open: status === 'open', names: [] };
    w.names.push({ name: String(r[N.NAME]), group: String(r[N.GROUP]), time: r[N.TIME] instanceof Date ? r[N.TIME].getTime() : 0 });
  });
  const joined = joinedRows().slice(1).filter(r => String(r[0]) === uid).map(r => ({ id: String(r[1]), title: title(String(r[1])), status: statusOf(String(r[1])), role: String(r[5] || '') === 'admin' ? 'admin' : '' })).filter(w => walls[w.id]);
  const created = Object.keys(walls).filter(id => creatorOf(walls[id]) === uid).map(id => ({ id, title: title(id), status: statusOf(id) }));
  // 個人代禱卡（「代禱卡」工作表）：只讀取這位使用者的那一列，沒有就不建立
  const csh = sheet(SH.CARDS);
  let card = null, cardUpdatedAt = 0, cardCount = 0;
  if (csh) {
    const cdata = csh.getDataRange().getValues();
    for (let i = 1; i < cdata.length; i++) {
      if (String(cdata[i][0]) !== uid) continue;
      const c = cleanCard(parseJson(cdata[i][2], null));
      const at = cdata[i][3];
      cardUpdatedAt = at instanceof Date ? at.getTime() : (typeof at === 'number' ? at : 0);
      const days = c.days.map((d, day) => ({ weekday: day, cat: d.cat, names: d.names.map(name => ({ name, onWall: !!onWall[name] })) }));
      card = { updatedAt: cardUpdatedAt, days };
      cardCount = days.reduce((s, d) => s + d.names.length, 0);
      break;
    }
  }
  const push = pushRows().filter(r => String(r[P.UID]) === uid).map(r => ({ time: String(r[P.TIME]), on: isTrue(r[P.ON]), dev: String(r[P.DEV] || ''), last: String(r[P.LAST] || '') }));
  return { listed: Object.values(byWall), joined, created, card, cardCount, cardUpdatedAt, push };
}

/* ---------- 每日禱告提醒（Web Push） ----------
   訂閱存在隱藏工作表「通知」；「觸發條件」每 5 分鐘跑一次 pushTick，時間到了就請 Cloudflare 的 /api/push 加密送出。
   VAPID 金鑰第一次用時由 /api/push 產生，存在指令碼屬性，不出現在程式碼裏。 */
const PUSH = { SHEET: '通知', HEAD: ['LINE userId', 'LINE名稱', 'endpoint', 'p256dh', 'auth', '提醒時間', '開啟', '時區', '語言', '裝置', '最後送出', '建立', '更新'], SENDER: 'https://praywall.pages.dev/api/push', MAX_PER_USER: 5 };
const P = { UID: 0, NAME: 1, EP: 2, KEY: 3, AUTH: 4, TIME: 5, ON: 6, TZ: 7, LANG: 8, DEV: 9, LAST: 10, CREATED: 11, UPDATED: 12 };
function pushSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(PUSH.SHEET);
  if (!sh) { sh = ss.insertSheet(PUSH.SHEET); sh.appendRow(PUSH.HEAD); sh.setFrozenRows(1); sh.hideSheet(); }
  return sh;
}
function pushRows() { const sh = SpreadsheetApp.getActive().getSheetByName(PUSH.SHEET); return sh ? sh.getDataRange().getValues().slice(1) : []; }
function vapid() {
  const props = PropertiesService.getScriptProperties();
  let v = parseJson(props.getProperty('VAPID') || '', null);
  if (v && v.publicKey && v.privateJwk) return v;
  return withLock(() => {
    v = parseJson(props.getProperty('VAPID') || '', null);
    if (v && v.publicKey && v.privateJwk) return v;
    const res = UrlFetchApp.fetch(PUSH.SENDER, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ op: 'keys' }), muteHttpExceptions: true });
    const k = parseJson(res.getContentText(), {});
    if (!k.ok || !k.publicKey) throw new Error('通知服務暫時無法使用，請稍後再試');
    v = { publicKey: k.publicKey, privateJwk: k.privateJwk, subject: 'https://praywall.pages.dev' };
    props.setProperty('VAPID', JSON.stringify(v));
    return v;
  });
}
function cleanTime(s) { if (s instanceof Date) s = Utilities.formatDate(s, tz(), 'HH:mm'); const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(s || '').trim()); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '07:00'; }
function cleanTz(s) { s = String(s || '').trim(); if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+){0,2}$/.test(s)) return tz(); try { Utilities.formatDate(new Date(), s, 'HH'); return s; } catch (e) { return tz(); } }
function findPush(sh, endpoint) { const d = sh.getDataRange().getValues(); for (let i = 1; i < d.length; i++) if (String(d[i][P.EP]) === endpoint) return { i: i + 1, row: d[i] }; return { i: 0, row: null }; }
function validSub(sub) {
  const ep = String(sub && sub.endpoint || ''), k = (sub && sub.keys) || {};
  if (!/^https:\/\/[a-z0-9.\-]+\.(googleapis\.com|mozilla\.com|push\.apple\.com|notify\.windows\.com|mozaws\.net)\//i.test(ep) || ep.length > 900) throw new Error('這個瀏覽器的通知設定無法使用');
  if (!/^[A-Za-z0-9_\-=]{40,120}$/.test(String(k.p256dh || '')) || !/^[A-Za-z0-9_\-=]{10,40}$/.test(String(k.auth || ''))) throw new Error('這個瀏覽器的通知設定無法使用');
  return { ep, key: String(k.p256dh), auth: String(k.auth) };
}
function pushSubscribe(user, req) {
  const s = validSub(req.sub);
  return withLock(() => {
    const sh = pushSheet(), f = findPush(sh, s.ep), now = new Date();
    const row = [user.userId, sheetText(user.displayName), s.ep, s.key, s.auth, "'" + cleanTime(req.time), true, cleanTz(req.tz), req.lang === 'en' ? 'en' : 'zh', sheetText(clip(req.dev, 30)), f.row ? "'" + String(f.row[P.LAST] || '') : '', f.row ? f.row[P.CREATED] : now, now];
    if (f.i) sh.getRange(f.i, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
    // 同一個人太多台裝置：刪掉最久沒更新的
    const d = sh.getDataRange().getValues(), mine = [];
    for (let i = 1; i < d.length; i++) if (String(d[i][P.UID]) === user.userId) mine.push({ i: i + 1, t: d[i][P.UPDATED] instanceof Date ? d[i][P.UPDATED].getTime() : 0 });
    mine.sort((a, b) => a.t - b.t).slice(0, Math.max(0, mine.length - PUSH.MAX_PER_USER)).map(x => x.i).sort((a, b) => b - a).forEach(i => sh.deleteRow(i));
    return { time: cleanTime(req.time), on: true };
  });
}
function pushSettings(user, req) {
  return withLock(() => {
    const sh = pushSheet(), f = findPush(sh, String(req.endpoint || ''));
    if (!f.row || String(f.row[P.UID]) !== user.userId) throw new Error('找不到這台裝置的提醒，請重新開啟');
    if (req.off) { sh.deleteRow(f.i); return { on: false }; }
    const time = cleanTime(req.time);
    sh.getRange(f.i, P.TIME + 1, 1, 3).setValues([["'" + time, true, cleanTz(req.tz || f.row[P.TZ])]]);
    sh.getRange(f.i, P.UPDATED + 1).setValue(new Date());
    return { time, on: true };
  });
}
function pushStatus(user, endpoint) {
  const r = pushRows().find(x => String(x[P.EP]) === String(endpoint || '') && String(x[P.UID]) === user.userId);
  return { publicKey: vapid().publicKey, mine: r ? { time: String(r[P.TIME]), on: isTrue(r[P.ON]) } : null, devices: pushRows().filter(x => String(x[P.UID]) === user.userId).length };
}
const DAY_ZH = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'], DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function reminderText(uid, lang, zone) {
  const wd = Number(Utilities.formatDate(new Date(), zone, 'u')) % 7;   // 1＝週一…7＝週日
  const card = readCard(uid), d = card && card.days[wd], n = d ? d.names.length : 0;
  const cat = d ? String(d.cat || '') : '';
  if (lang === 'en') return { title: 'Time to pray', body: n ? `${DAY_EN[wd]}: pray for the ${n} name${n > 1 ? 's' : ''} on your card today.` : 'Open your prayer card and pray for your friends.' };
  return { title: '禱告的時候到了', body: n ? `今天${DAY_ZH[wd]}${cat ? '（' + cat + '）' : ''}，為代禱卡上的 ${n} 位禱告。` : '打開代禱卡，為你的朋友禱告。' };
}
function sendPushes(list) {   // list: [{ row, payload }]
  if (!list.length) return [];
  const v = vapid(), out = [];
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    const res = UrlFetchApp.fetch(PUSH.SENDER, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ op: 'send', vapid: v, messages: part.map(x => ({ endpoint: x.row[P.EP], p256dh: x.row[P.KEY], auth: x.row[P.AUTH], payload: JSON.stringify(x.payload), ttl: 3 * 3600 })) }) });
    const r = parseJson(res.getContentText(), {});
    part.forEach((x, k) => out.push(r.ok && r.results ? r.results[k] : { status: res.getResponseCode() || 500 }));
  }
  return out;
}
function pushTest(user, endpoint) {
  const sh = pushSheet(), f = findPush(sh, String(endpoint || ''));
  if (!f.row || String(f.row[P.UID]) !== user.userId) throw new Error('找不到這台裝置的提醒，請重新開啟');
  const m = reminderText(user.userId, String(f.row[P.LANG]), cleanTz(f.row[P.TZ]));
  const r = sendPushes([{ row: f.row, payload: { ...m, url: './?tab=card', tag: 'pw-test' } }])[0] || {};
  if (r.status === 404 || r.status === 410) { withLock(() => { const g = findPush(sh, String(endpoint)); if (g.i) sh.deleteRow(g.i); }); throw new Error('這台裝置的通知已經失效，請重新開啟提醒'); }
  if (!(r.status >= 200 && r.status < 300)) throw new Error('送不出去（' + (r.status || '?') + '），請稍後再試');
  return { sent: true };
}
/** 觸發條件（時間驅動，每 5 分鐘）執行這個函式 */
function pushTick() {
  const sh = SpreadsheetApp.getActive().getSheetByName(PUSH.SHEET); if (!sh) return;
  const d = sh.getDataRange().getValues(), now = new Date(), due = [];
  for (let i = 1; i < d.length; i++) {
    const r = d[i]; if (!isTrue(r[P.ON]) || !r[P.EP]) continue;
    const zone = cleanTz(r[P.TZ]), today = Utilities.formatDate(now, zone, 'yyyy-MM-dd');
    if (String(r[P.LAST]) === today) continue;
    const hm = Utilities.formatDate(now, zone, 'HH:mm').split(':'), cur = Number(hm[0]) * 60 + Number(hm[1]);
    const t = cleanTime(r[P.TIME]).split(':'), at = Number(t[0]) * 60 + Number(t[1]);
    if (cur < at || cur - at > 90) continue;   // 時間到了才送；超過一個半小時（例如服務暫停）就等明天
    due.push({ i: i + 1, row: r, today, payload: { ...reminderText(String(r[P.UID]), String(r[P.LANG]), zone), url: './?tab=card', tag: 'pw-daily' } });
  }
  if (!due.length) return;
  const res = sendPushes(due), gone = [];
  due.forEach((x, k) => {
    const s = (res[k] || {}).status;
    if (s === 404 || s === 410 || s === 403) gone.push(x.i);
    else if (s >= 200 && s < 300) sh.getRange(x.i, P.LAST + 1).setValue("'" + x.today);   // 前面加 ' 以免試算表把日期轉成日期格式
  });
  gone.sort((a, b) => b - a).forEach(i => sh.deleteRow(i));
}
