import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from harness import *
with sync_playwright() as P:
    B=P.chromium.launch()
    T=Phone(P,B,'新朋友','liff',U('新朋友'),'新朋友',pre="localStorage.removeItem('pw.tour');localStorage.removeItem('pw.tour.card');")
    T.go('?tab=card',3000)
    steps=0
    while T.has('#tour-next') and steps<15:
        T.click('#tour-next',400); steps+=1
    if steps: ok('新朋友',f'第一次使用有導覽（{steps} 步）走完')
    else: issue('新朋友','第一次使用沒有導覽')
    T.check_errors('導覽')
    T.click('#help',800) if T.has('#help') else None
    T.check_errors('使用教學')
    # 深色模式
    btn=T.pg.query_selector('.theme-btn, [aria-label*="深色"], button:has-text("☾")')
    T.go('?install',2000); t=T.text()
    if '主畫面' in t or '安裝' in t: ok('新朋友','安裝到主畫面說明頁')
    else: issue('新朋友','安裝頁打不開', t[:80])
    T.check_errors('安裝頁')
    T.pg.goto('https://praywall.pages.dev/move'); T.pg.wait_for_timeout(1500)
    if '同步' in T.text('body'): ok('新朋友','搬家教學頁')
    else: issue('新朋友','搬家教學頁打不開')
    T.check_errors('搬家教學')
    # 電腦版
    D=Phone(P,B,'電腦使用者','desktop')
    D.go('?tab=card',2500)
    if D.has('[data-login]'): ok('電腦使用者','電腦打開顯示登入按鈕')
    else: issue('電腦使用者','電腦沒有登入按鈕', D.text()[:100])
    D.click('[data-login]',1500)
    if any('access.line.me' in u for u in D.ext+[D.pg.url]): ok('電腦使用者','電腦用網頁版 LINE 登入（可掃 QR）')
    else: issue('電腦使用者','電腦登入沒有開 LINE 登入頁', D.ext[-2:])
    D.check_errors('電腦')
    B.close()
print('ISSUES', len(ISSUES))
