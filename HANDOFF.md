# 交接重點：我的代禱卡．小區代禱牆（2027-01-01 更新）

## 網址與位置
- 網站：https://praywall.pages.dev/（Cloudflare Pages，專案名 praywall，GitHub `isaiahovercomer/line-prayer-wall` main 推上去就自動部署）
- LINE 入口（群組裡請貼這個）：https://liff.line.me/2012412693-LFVpYPMf
- 搬家教學：https://praywall.pages.dev/move
- LIFF ID `2012412693-LFVpYPMf`，在 LINE Login channel「活動報名」`2012412693`（Provider CITC）
  - LINE Login 的 Callback URL 已加 `https://praywall.pages.dev/`（網頁版 LINE Login 用）
- 後端 Apps Script「我的代禱卡．小區代禱牆 後端」，專案 `1g-qxKDvIzmuaRLDnfbktSXgve3HMUKJEoO0onObBpc9WHZar4-ss2Vjh`，**部署第 14 版**（2027-01-01）；v1.24.0 的後端修改尚未部署，需重新部署 Apps Script 才生效
  - 網頁應用程式網址 `https://script.google.com/macros/s/AKfycbzftHK_A8R2ZggkERNxaZV2tahMPvc3nNjHj5YiRt3zjenPhrnujr43Ko49A8StzGky6w/exec`
  - 指令碼屬性 `LINE_CHANNEL_SECRET`（使用者自己在總管理頁貼的，網頁登入要用）、`OLD_FB_KEY`（舊站公開金鑰，自動抓）
- 試算表 `1VFTybOGvUi2nela3RJkbXl44PN1IMbQaRmUoHRW75cU`：代禱牆、代禱名單、發布者（使用者 = 總管理者）、代禱卡、參與紀錄、舊代禱卡、隱藏的 登入
- 寫信整合：`isaiahovercomer/line-love-letter`（GitHub Pages），LIFF `2012412693-IhnpCNtr`，常駐活動 `PRAYCARD`
- 版本 v1.12.0：每頁最下面顯示「我的代禱卡．小區代禱牆 v1.12.0（日期）」（index.html 的 `APP_VERSION`／`APP_DATE`、move.html 頁尾），sw.js 快取名 `prayer-wall-v1.12.0`；改版前執行 `sh scripts/bump-version.sh`（新功能）／`patch`／`major`，三處一起更新（規則也寫在 CLAUDE.md）
- 版本號用「主版.次版.修補」（語意化版本）：小修正加修補（1.12.0→1.12.1）、新功能加次版並把修補歸零（→1.13.0）、整個大改版加主版（→2.0.0）

## 舊站「金香壇代禱卡」搬家（已完成）
- 舊站 `shc5556-hsinhua.github.io/praycards/`（另一個 GitHub 帳號，使用者自己上傳）：
  - `index.html` 已換成轉址頁（每次都帶 `#n=名單&s=同步碼`）
  - `bridge.html` 已上傳（新站第一次打開會去讀這個瀏覽器的舊名單）
  - `old.html` 是舊版本尊
- 舊站 Firestore 匯出檔（240 份有名字的名單、3,689 個名字）已匯入「舊代禱卡」工作表，以 SHA-256(同步碼) 當 key
- 同步碼接回：`claimOld`（可不登入），先查舊站 Firestore，再用備份
- 舊站每支手機都會自動產生同步碼，存在當初用的那個瀏覽器（LINE 內建瀏覽器或 Safari／Chrome）

## 安全修正（v1.21.2，從 audit-fix-2026-12 移植）
- **後端要重新部署 Code.gs 才生效**（目前部署的第 13 版還沒有這些）；前端先上線也沒關係
- 寫進試算表的使用者文字一律經 `sheetText()`；刪改名字（removeName／removeNames／editName）要是成員或管理者；舊站連不上時 `claimOld` 丟「舊站連線失敗，請稍後重試」不回「沒有」，前端 `autoMigrate` 保留同步碼下次再試
- 代禱卡多裝置衝突用 main 的三方合併（`saveCard(user, card, base)` → `mergeCardEdit`），舊分支的 cardVersion／CARD_CONFLICT 沒有移植
- 回歸測試：`node --test tests/*.test.js`

## 登入（這兩天修了很多次，重點）
- LINE 小程式（LIFF 視窗）：自動登入
- **LINE 內建瀏覽器**（在聊天室點 praywall.pages.dev）：LIFF 的 liff.login 在 iPhone 會 400，**絕對不要用**；改用網頁版 LINE Login（`webLogin` → `access.line.me/oauth2/v2.1/authorize`，回來 `?code=&state=pw…`，後端 `lineCode` 用 Channel secret 換通行證），在 LINE 裡會自動登入
- 手機 Safari／Chrome：按「同步代禱名單」直接打開 LINE（`liffOpenUrl()` 帶 import／sync／mv），在 LINE 裡自動登入並同步
- 防繞圈：同一頁只登入一次（`LOGGING_IN`）、同分頁最多 2 次（`pw.logintry`）、登入失敗顯示 `loginFailed()` 說明頁
- 網頁登入設定 `loginConfig` 只快取「已啟用」

## 這次對話做的其他功能
- 一鍵同步舊名單：`autoMigrate()`（合併、不覆蓋；存檔失敗不清搬家資料；同一份不重複）
- 沒登入時的「手機模式」（`GUEST`），代禱卡存在手機
- 空的代禱卡顯示「從這支手機找舊代禱卡／用同步碼接回」
- 搬家教學頁 `move.html`（5 種方法、截圖與動畫示範，圖在 `guide/`）
- 代禱牆轉傳：邀請文字＝標題＋簡短說明＋連結（不含名單）；不在 LIFF 時跳出轉傳選單（傳圖卡＝打開 LINE、傳邀請文字到 LINE、複製）
- 網址預覽圖 `img/og.jpg`（1200×630）與 og 標籤
- 代禱牆名單每個名字加信封，點了寫「流通神聖的愛」的信；寫完「從哪裡來就回到哪裡」（`from=praywall&wall=ID` 或 `from=praycard`）

## 11-23～11-24 追加
- **登入後跳出再進來名單不見**（使用者錄影）：手機 Safari 打開 LINE 之後，留在 Safari 的那個分頁會再跑 LIFF 登入，看起來像「名單沒了」。修法：
  - `OPENED_IN_LINE`：手機瀏覽器帶 liff.state 又沒登入，就判定是「打開 LINE 後留下的分頁」，不再登入
  - 沒登入且代禱卡空的時候（`guestNote()`），先顯示「名單在你的 LINE 帳號裡，沒有不見」＋大按鈕「登入 LINE，看我的名單」
- **Safari 加到主畫面**（`STANDALONE`）：主畫面 App 不能跳到 LINE 再回來，改成 `window.open` 開網頁版 LINE Login，登入完後端把通行證暫放 10 分鐘（`handoff`，鍵 `ho_`+id），主畫面 App 輪詢 `takeHandoff` 拿到就登入；登入那一頁顯示「✓ 登入好了，請回到主畫面…」
- **品牌風格改版**（照原作代禱卡與品牌風格指南）：
  - 色票：米白 #FDF8EE、石榴紅 #A23538、粉石榴 #C25B5B、葉綠 #9FB89A、金葉 #D4BC70、墨黑 #2A2523；延伸 酒紅 #6E2328、蜜桃粉 #F1C9C4、橄欖綠 #5F7A5A、暖杏 #F3E7D3、琥珀金 #B8892F；比例 70/20/10、不用冷色
  - 字型 Noto Serif TC；按鈕三圓角一小角；分隔線＝細紅線＋小石榴；扁平插畫、大石榴裁在邊緣；logo＝單色半顆石榴（`POM_SVG`）
  - 圖示 `icons/`、預覽圖 `img/og.jpg`、主題橫幅 `img/hero-*`、教學頁 `move.html` 與截圖 `guide/` 都重做
  - 還保留天藍／墨藍／湖水綠三個冷色主題，使用者還沒決定要不要拿掉
- **寫信（line-love-letter）**：
  - 存成圖片分享時不再附檔名（以前 `navigator.share` 帶 `title`，LINE 會多送一則「流通神聖的愛-給某某-日期.png」文字）
  - 所有信紙上方都不顯示活動名稱（`actLabel()` 回傳空字串，留白保持版面）；LINE 圖卡標題仍有活動名稱
  - 寫信頁從代禱牆來顯示「‹ 回到代禱牆」
  - 寫信網站 sw 快取 `loveletter-v19`

## 11-26 速度優化（v1.13.0，後端第 10 版）
- 從 LINE 圖卡打開（`?liff.state=`）且已有通行證：`liffStateShortcut()` 先把網址換成目標，不等 LINE 元件、不再整頁轉一次
- 首頁 `boot` 拿到的每面代禱牆先存進快取（`seedWalls()`），點進代禱牆直接顯示，背景再更新
- 第一次用 LINE 身分登入：後端在第一個請求順便回 `newSession`，不再另外跑 `session`（舊後端時前端會背景補拿）
- 後端：通行證放 CacheService（`ss_`+token，6 小時），不再每次讀整張「登入」表；`touchMember` 30 分鐘內不重寫「最後開啟」
- Apps Script 每個請求本身約 1～3 秒（冷啟動更久），這是 Google 那邊的底線；能做的是「先顯示快取、背景更新」

## 12-05 修「LINE 登入沒有完成（LIFF 登入回來沒有接上）」
- 原因：一般瀏覽器（iPhone Safari、Android Chrome…）要登入時，前端先問後端「網頁版登入開了沒」（`loginConfig`，5 秒逾時）。Google 慢或失敗時就退回 LIFF 登入；LIFF 登入在手機上會跳 LINE App，回來常是另一個分頁，LIFF 的一次性鑰匙不見 → 「登入沒有完成」
- 修法：
  - `WEB_LOGIN` 預設就是開（後端早已設好 secret），只有後端明確回 `webLogin:false` 才關；不再相信手機上舊版留下的 `pw.weblogin=0`
  - 啟動時 `loadLoginConfig()` 改成背景跑，不讓畫面等 Google
  - `liffReturnFailed()`：萬一還是 LIFF 登入回來沒接上，自動改用網頁版 LINE Login 再登入一次，不再直接顯示錯誤頁
- 測試：`tests/login-matrix.py`（12 種瀏覽器 × 7 種入口 × 後端正常／很慢／失敗／舊紀錄，210 種全部登入成功、LIFF 400 為 0；舊版在「很慢／失敗」時會失敗，可重現）
- 12-05 下午追加（v1.18.2，後端第 11 版）：有人回報「網頁跟 LINE 無限循環切換」。LINE 自動登入失敗時會把人送回原網頁（常是新分頁／新視窗），分頁自己的次數（sessionStorage）歸零擋不住 → 一直自動登入。
  - 改用整個瀏覽器共用的紀錄 `pw.autologin`：3 分鐘內自動登入 2 次沒成功就停，顯示說明頁（`loginFailed('loop')`），使用者按「再試一次」時加 `disable_auto_login=true`（LINE 官方建議）；登入成功（`setSession`）就清掉
  - 停下來時記一筆到試算表「診斷」工作表（`diag`，時間／種類／網址／瀏覽器），可看出是哪種手機
  - 測試：`tests/login-loop.py`

## 12-05 傍晚：手機瀏覽器／主畫面 App 改成「用 LINE App 登入」（v1.19.0，後端第 12 版）
- 回報：iPhone Safari 按「登入 LINE」出現 LINE 的帳號密碼頁（自動登入沒作用），聖徒不記得密碼、也會怕被盜；主畫面 App 也登不進去，而且沒有「在 LINE 裏打開」
- 做法（`MOBILE_EXT`＝手機上不在 LINE 裏的瀏覽器，含主畫面 App）：
  - 按登入 → `lineAppLogin()`：開 `liff.line.me/…?ho=一次性代碼`（LINE App 裏本來就登入）→ LINE 裏 `giveHandoff()` 呼叫後端 `putHandoff` 寄放通行證（10 分鐘）＋顯示「✓ 登入好了，回到剛才的畫面」
  - 原畫面 `waitHandoff()` 每 2.5 秒＋回到畫面時去領（`handoff`）；彈出視窗被擋、整頁跳走的情況，下次打開時 `claimPendingHandoff()` 會領
  - 手機上不再自動跳登入（`doLogin` 非使用者按的 → 顯示「這支手機」的代禱卡＋登入按鈕）
  - 主畫面 App 也顯示「在 LINE 裏打開」
  - LINE 內建瀏覽器仍用網頁版 LINE Login（在 LINE 裏會自動登入）；電腦仍用網頁版（可掃 QR）
- 測試：`tests/login-lineapp.py`（iPhone Safari／主畫面 App／Android Chrome／登入過／彈出視窗被擋）
- 12-11 補修（Android 主畫面 App 按「我已經登入好了」顯示「還沒收到登入」）：Android 的 LINE 常用「LINE 內建瀏覽器」（UA 沒有 LIFF）打開 liff 網址，舊版只在 LIFF 視窗才寄放通行證 → 永遠收不到。改成任何 LINE 這一側（LIFF 或內建瀏覽器）帶著 `ho` 打開、登入好了就 `giveHandoff`；`ho` 改放網址最前面；各步驟記到「診斷」工作表（kind=ho：start／arrive／give-ok／give-fail／claim-ok）。`tests/login-lineapp.py` 加了「Android LINE 內建瀏覽器」這一側（舊版可重現失敗）

## 12-24 放上代禱牆的選牆清單（v1.21.0）
- `toWallChoices()`：JOINED（參與）＋ WALLS 裏 `mine` 的（建立）合併去重，只列開放中的；管理員另有「顯示其他代禱牆」（`TOWALL.all`）。修復紀錄寫在 CHANGELOG.md

## 12-24 全面體檢（v1.21.1，後端第 13 版）
- 測試工具：`tests/audit/`（Node 跑真的 Code.gs＋Playwright 扮成各種使用者），細節見其 README；修了什麼見 CHANGELOG.md
- 重點：代禱卡存檔改成三方合併（`saveCard(user, card, base)` → `mergeCardEdit`；前端 `BASE_CARD`）；刪除整面牆只限建立者／管理員（`canDelete`）

## 12-30 iPhone 主畫面 App 登入（v1.21.4）
- `IOS_HOME_APP`：lineAppLogin 改用 `line://app/{LIFF_ID}?ho=…`（`lineAppScheme()`），全頁 liff.line.me 連結在主畫面 App 被攔下改走 App 網址；繞回本頁（liff.state 含 pending ho）→ `waitHandoff(ho, back, true)`。測試 `tests/login-ios-homeapp.py`

## 2027-01-01 總管理後台使用情形（v1.22.0，後端第 14 版）
- 後端：`ping`（logVisit，寫「登入紀錄」隱藏工作表，open 每台每天一次）、`adminUsage`（彙整登入紀錄／登入／代禱卡／參與紀錄／代禱名單／代禱牆／舊代禱卡）
- 前端：`recordVisit()`（登入時＋每天第一次打開；`LOGIN_HOW` 記登入方式；`devLabel()` 裝置）；後台 `ATAB` 五頁籤；地圖用 lib/world.json
- `functions/geo.js`：Cloudflare Pages Function 回傳 request.cf 的國家／城市／經緯度
- 測試：tests/audit/run6_admin.py

## 2027-01-01 每日禱告提醒＋後台看名字（v1.23.0，後端第 15 版）
- 前端：`rmWhy()`（''／line／ios／old）、`rmEnable`／`rmDisable`／`rmSync`、`maybeAskReminder()`（登入後 2.5 秒，`pw.push.ask`）、`reminderSheet()`、`reminderFlow()`（頁尾 `#rm-link`）；sw.js 加 push／notificationclick
- 後端：「通知」工作表（時間與日期前面加 ' 以免被轉成日期）；`pushTick` 要在 Apps Script「觸發條件」設「時間驅動・分鐘計時器・每 5 分鐘」；VAPID 存指令碼屬性 `VAPID`
- `functions/api/push.js`：op=keys 產生金鑰、op=send 加密送出（只允許 FCM／Mozilla／Apple／Windows 推播主機）
- 後台：`adminUser(uid)`（列名、參與、建立、代禱卡人數、提醒）；`wallRows(..., { peek: true })` 看名字
- 測試：tests/audit/run7_reminder.py（模擬 PushManager／Notification；emulator 有 /__pushes、/__tick）

## 2027-01-01 總管理後台看個人代禱卡（v1.24.0）— 隱私變更
- **需重新部署 Apps Script**：`Code.gs` 的 `adminUser` 已更新，重新部署 Apps Script 後才會回傳個人代禱卡內容；前端先上線也相容舊後端（只顯示人數）
- 隱私變更：個人代禱卡原本只有本人看得到，現在本人與總管理者看得到（總管理後台點選使用者）；一般使用者、代禱牆建立者、協助管理者都看不到（`adminUser` 仍用 `requirePublisher`）
- `adminUser` 回傳：原本牆上列名（每個名字有 `time`、`group`，牆有 `status`: open／closed／deleted）＋ `card`（`updatedAt`、`days` 依星期／類別分組，名字有 `onWall` 是否也在牆上）＋ `cardCount`、`cardUpdatedAt`；只回傳該 uid 的資料，不含同步碼／通行證／舊站資料；`adminOverview`／`adminUsage` 仍只給人數，不洩漏卡片內容
- 前端：使用者摘要整列可點、`aria-expanded`；個人代禱卡在列名前面；牆上名字顯示填寫時間與排；錯誤可重試；重新整理清除 `AUSER` 快取並重載目前展開的使用者；`setSession` 切換帳號或登出時清 `AUSER`／`ADMIN`／`USAGE` 等記憶體快取（不寫 localStorage／sessionStorage）
- 隱私文字：`editHint`、`alsoCardHelp`、`privateNames`、`cardPrivacy`、`adCardCount`、`myVisitsNote` 統一顯示「本人和系統看得到」，不寫出總管理者
- 測試：`tests/admin-user-names.test.js`、`node --test tests/*.test.js`

## 還沒做／待確認
- 真機確認：Android Chrome、iPhone 主畫面 App 開啟提醒並在設定時間收到通知
- 真機確認：在 LINE 聊天室點 praywall.pages.dev 能自動登入；從手機瀏覽器按「同步代禱名單」能打開 LINE 並同步
- 在 LINE 內建瀏覽器裡按「傳代禱牆圖卡」不一定能切到 LINE 小程式（切不過去時可用「傳邀請文字到 LINE」）
- 真機確認：iPhone 主畫面 App 的登入（handoff）、分享圖片不再多一行檔名
- 舊站 QR code、教學簡報裡的網址之後要換成新站
- GitHub Pages 舊網址（isaiahovercomer.github.io/line-prayer-wall）還開著，確認新站沒問題後可關掉

## 測試與部署方式
- 預覽模式：`?demo&notour`、`?demo=wall`、`?demo=invite`、`?demo=creator`、`?tab=card|walls|new`
- 測試腳本（本機 /tmp，換對話會不見）：模擬各瀏覽器 × 各入口的登入矩陣、搬家、轉傳
- 後端更新：Apps Script 編輯器 `monaco.editor.getModels()[0].setValue(...)` → Ctrl+S → 部署 → 管理部署作業 → 編輯 → 建立新版本 → 部署（網址不變）
- 使用者的 Chrome（Claude in Chrome）常常沒連上；雲端電腦 box「main」的 Chrome 已登入 Google 與 LINE，可用 CDP（localhost:9222）操作
- 注意：用已登入使用者帳號的瀏覽器測搬家，會把測試名字寫進使用者的代禱卡（這次發生過，已清掉）
