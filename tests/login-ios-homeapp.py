# iPhone 主畫面 App 用 LINE 登入：改走 line://app/…（萬用連結在主畫面 App 不會跳 LINE）；LINE 網址繞回本頁時回到等待畫面。要先開 tests/audit/gas-emulator.js
import sys; sys.path.insert(0,__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'audit'))
from harness import *
reset()
with sync_playwright() as P:
    B=P.chromium.launch()
    # iPhone 主畫面 App
    UA['iosapp']=IOS+' Mobile/15E148'
    G=Phone(P,B,'iPhone主畫面','iosapp',pre="Object.defineProperty(navigator,'standalone',{get:()=>true});")
    G.pg.add_init_script("window.__schemes=[]; const _a=Object.getOwnPropertyDescriptor(Location.prototype,'href');")
    G.go('?tab=card',2500)
    print('畫面:', G.text()[:40].replace('\n',' '))
    # 監看 line:// 導向
    G.ev("window.addEventListener('beforeunload',()=>{})")
    G.click('[data-login]',1200)
    t=G.text()
    print('按登入後:', '請在 LINE 裏確認' in t, '| 網址還在本頁:', G.pg.url.startswith('https://praywall'), '| liff.line.me 開了嗎:', any('liff.line.me' in u for u in G.ext))
    ho=G.ev("localStorage.getItem('pw.ho')")
    href=G.ev("(document.querySelector('a[href^=\"line://\"]')||{}).href||''")
    print('在LINE裏打開按鈕:', href[:60])
    # LINE 這邊（LIFF）用同一個 ho 打開
    L=Phone(P,B,'LINE','liff',U('主畫面測試'),'主畫面測試')
    L.go(f'?ho={ho}&tab=card',3500); print('LINE 提示:', L.has('.ho-done'))
    G.pg.wait_for_timeout(4000)
    print('主畫面登入:', G.ev("!!localStorage.getItem('pw.session')"), G.errs, G.cons)
    # 繞回本頁的情況
    H=Phone(P,B,'iPhone主畫面2','iosapp',pre="Object.defineProperty(navigator,'standalone',{get:()=>true});localStorage.setItem('pw.ho','ABCDEFGHJKLMNPQRSTUVWXYZab');localStorage.setItem('pw.ho.at',String(Date.now()));")
    H.go('?liff.state=%3Fho%3DABCDEFGHJKLMNPQRSTUVWXYZab%26tab%3Dcard',2500)
    t=H.text(); print('繞回本頁:', '請在 LINE 裏確認' in t, 'LINE 剛才沒有打開' in t, H.errs)
    B.close()
