# 防循環測試：LINE 自動登入失敗、把人送回原網頁（每次像新分頁）時，最多自動跳 2 次就停，按「再試一次」改用 disable_auto_login
import json, os, mimetypes, urllib.parse
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AND='Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
CASES=[('LINE內建 Android',AND+' Line/14.19.1/IAB','https://praywall.pages.dev/?tab=card',''),
       ('LINE內建 iOS',IOS+' Mobile/15E148 Safari Line/14.19.1','https://praywall.pages.dev/?wall=W1',''),
       ('Android Chrome 登入過',AND,'https://praywall.pages.dev/?tab=card',"localStorage.setItem('pw.ever','1');"),
       ('iPhone Safari 登入過',IOS+' Version/18.1 Mobile/15E148 Safari/604.1','https://praywall.pages.dev/',"localStorage.setItem('pw.ever','1');"),
       ('LIFF 視窗',IOS+' Mobile/15E148 Safari Line/14.19.1 LIFF/1.0','https://praywall.pages.dev/?tab=card','')]
diag=[]
for name,ua,url,pre in CASES:
    auth=[]
    inclient='LIFF/' in ua
    FAKE="window.liff={init:async()=>{},isLoggedIn:()=>false,isInClient:()=>%s,login:()=>{location.href='https://access.line.me/oauth2/v2.1/authorize?liffloop=1&state=x'},getIDToken:()=>null,isApiAvailable:()=>false,getContext:()=>({type:'none'}),logout:()=>{}};" % ('true' if inclient else 'false')
    def router(r):
        u=r.request.url
        if 'static.line-scdn.net' in u: return r.fulfill(status=200, content_type='text/javascript', body=FAKE)
        if 'script.google.com' in u:
            b=json.loads(r.request.post_data or '{}')
            if b.get('action')=='diag': diag.append(b.get('where'))
            return r.fulfill(status=200, content_type='application/json', body=json.dumps({"ok":True,"webLogin":True}))
        if 'access.line.me' in u:
            auth.append(u)
            if len(auth)>8: return r.fulfill(status=200, content_type='text/html', body='<h1>STOP</h1>')
            # 自動登入失敗：LINE 把人送回原本的網頁（不是 callback）
            return r.fulfill(status=200, content_type='text/html', body='<p>LINE</p><script>setTimeout(()=>location.replace(%s),300)</script>' % json.dumps(url))
        if u.startswith('https://praywall.pages.dev/'):
            path=u.split('praywall.pages.dev/')[1].split('?')[0].split('#')[0] or 'index.html'
            f=os.path.join(ROOT,path)
            if os.path.isfile(f): return r.fulfill(status=200, content_type=mimetypes.guess_type(f)[0], body=open(f,'rb').read())
            return r.fulfill(status=404, body='')
        return r.abort()
    with sync_playwright() as p:
        b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844}, user_agent=ua, locale='zh-TW', service_workers='block'); c.route('**/*',router)
        c.add_init_script("try{sessionStorage.clear();localStorage.setItem('pw.oldchk','1');localStorage.setItem('pw.tour','99');"+pre+"}catch(e){}")   # 每次都像新分頁
        pg=c.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:80]))
        pg.goto(url); pg.wait_for_timeout(9000)
        h1=pg.evaluate("(document.querySelector('h1')||{}).innerText||''"); help_=pg.evaluate("!!document.body.innerText.match(/來回跳/)")
        n1=len(auth)
        # 使用者按「再試一次登入」
        btn=pg.query_selector('#lf-retry')
        dis=None
        if btn and btn.is_visible():
            btn.click(); pg.wait_for_timeout(1500)
            dis=('disable_auto_login=true' in auth[-1]) if len(auth)>n1 else 'no-auth'
        print(f"{name:18}| 自動跳LINE {n1} 次後停下 | 畫面: {h1} | 說明: {help_} | 按再試→關自動登入: {dis} | errs {errs}")
        b.close()
print('diag', diag)
