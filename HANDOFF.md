# 交接重點：我的代禱卡．小區代禱牆（2026-11-22）

## 網址與位置
- 網站：https://praywall.pages.dev/（Cloudflare Pages，專案名 praywall，GitHub `isaiahovercomer/line-prayer-wall` main 推上去就自動部署）
- LINE 入口（群組裡請貼這個）：https://liff.line.me/2012412693-LFVpYPMf
- 搬家教學：https://praywall.pages.dev/move
- LIFF ID `2012412693-LFVpYPMf`，在 LINE Login channel「活動報名」`2012412693`（Provider CITC）
  - LINE Login 的 Callback URL 已加 `https://praywall.pages.dev/`（網頁版 LINE Login 用）
- 後端 Apps Script「我的代禱卡．小區代禱牆 後端」，專案 `1g-qxKDvIzmuaRLDnfbktSXgve3HMUKJEoO0onObBpc9WHZar4-ss2Vjh`，**部署第 8 版**
  - 網頁應用程式網址 `https://script.google.com/macros/s/AKfycbzftHK_A8R2ZggkERNxaZV2tahMPvc3nNjHj5YiRt3zjenPhrnujr43Ko49A8StzGky6w/exec`
  - 指令碼屬性 `LINE_CHANNEL_SECRET`（使用者自己在總管理頁貼的，網頁登入要用）、`OLD_FB_KEY`（舊站公開金鑰，自動抓）
- 試算表 `1VFTybOGvUi2nela3RJkbXl44PN1IMbQaRmUoHRW75cU`：代禱牆、代禱名單、發布者（使用者 = 總管理者）、代禱卡、參與紀錄、舊代禱卡、隱藏的 登入
- 寫信整合：`isaiahovercomer/line-love-letter`（GitHub Pages），LIFF `2012412693-IhnpCNtr`，常駐活動 `PRAYCARD`
- 前端 service worker 快取名目前 `prayer-wall-v21`（改前端要一起加 1）

## 舊站「金香壇代禱卡」搬家（已完成）
- 舊站 `shc5556-hsinhua.github.io/praycards/`（另一個 GitHub 帳號，使用者自己上傳）：
  - `index.html` 已換成轉址頁（每次都帶 `#n=名單&s=同步碼`）
  - `bridge.html` 已上傳（新站第一次打開會去讀這個瀏覽器的舊名單）
  - `old.html` 是舊版本尊
- 舊站 Firestore 匯出檔（240 份有名字的名單、3,689 個名字）已匯入「舊代禱卡」工作表，以 SHA-256(同步碼) 當 key
- 同步碼接回：`claimOld`（可不登入），先查舊站 Firestore，再用備份
- 舊站每支手機都會自動產生同步碼，存在當初用的那個瀏覽器（LINE 內建瀏覽器或 Safari／Chrome）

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

## 還沒做／待確認
- 真機確認：在 LINE 聊天室點 praywall.pages.dev 能自動登入；從手機瀏覽器按「同步代禱名單」能打開 LINE 並同步
- 在 LINE 內建瀏覽器裡按「傳代禱牆圖卡」不一定能切到 LINE 小程式（切不過去時可用「傳邀請文字到 LINE」）
- 舊站 QR code、教學簡報裡的網址之後要換成新站
- GitHub Pages 舊網址（isaiahovercomer.github.io/line-prayer-wall）還開著，確認新站沒問題後可關掉

## 測試與部署方式
- 預覽模式：`?demo&notour`、`?demo=wall`、`?demo=invite`、`?demo=creator`、`?tab=card|walls|new`
- 測試腳本（本機 /tmp，換對話會不見）：模擬各瀏覽器 × 各入口的登入矩陣、搬家、轉傳
- 後端更新：Apps Script 編輯器 `monaco.editor.getModels()[0].setValue(...)` → Ctrl+S → 部署 → 管理部署作業 → 編輯 → 建立新版本 → 部署（網址不變）
- 使用者的 Chrome（Claude in Chrome）常常沒連上；雲端電腦 box「main」的 Chrome 已登入 Google 與 LINE，可用 CDP（localhost:9222）操作
- 注意：用已登入使用者帳號的瀏覽器測搬家，會把測試名字寫進使用者的代禱卡（這次發生過，已清掉）
