# 手機瀏覽器／主畫面 App「用 LINE App 登入」測試：按登入 → 打開 LINE 裏的代禱卡（帶 ho）→ LINE 裏寄放通行證 → 回到原畫面自動登入，不會出現帳號密碼頁
import json, os, mimetypes, urllib.parse, time
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATS=['家人','親戚','好友','同事(學)','鄰居','聖徒','馬路']
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
AND='Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
HO={}; LOG=[]
def mk(in_client):
    return "window.liff={init:async()=>{},isLoggedIn:()=>%s,isInClient:()=>%s,login:()=>{window.__liffLogin=1},logout:()=>{},getIDToken:()=>%s,getDecodedIDToken:()=>({exp:9e9}),isApiAvailable:()=>false,getContext:()=>({type:'none'})};" % (('true','true',"'tok'") if in_client else ('false','false','null'))
def router_for(in_client, opened):
    def router(r):
        u=r.request.url
        if 'static.line-scdn.net' in u: return r.fulfill(status=200, content_type='text/javascript', body=mk(in_client))
        if 'script.google.com' in u:
                b=json.loads(r.request.post_data or '{}'); a=b.get('action'); LOG.append(a)
                out={"ok":True}
                if a=='handoff': out={"ok":True,"session":HO.pop(b.get('id'),None)}
                elif a=='putHandoff': HO[b['id']]={"token":"PAIR","expires":9e15}
                elif a=='boot': out={"ok":True,"me":{"userId":"U","displayName":"蔡姊妹"},"created":[],"card":{"days":[{"cat":c,"names":['王伯伯']} for c in CATS]},"onWall":{},"walls":[]}
                elif a=='loginConfig': out={"ok":True,"webLogin":True}
                elif a=='claimOld': out={"ok":True,"found":False}
                if 'idToken' in b and a!='session': out=dict(out,newSession={"token":"L","expires":9e15})
                return r.fulfill(status=200, content_type='application/json', body=json.dumps(out))
        if 'access.line.me' in u: LOG.append('WEB-AUTHORIZE'); return r.fulfill(status=200, content_type='text/html', body='<h1>LINE password page</h1>')
        if u.startswith('https://liff.line.me/'): opened.append(u); return r.fulfill(status=200, content_type='text/html', body='<h1>LINE App</h1>')
        if u.startswith('https://praywall.pages.dev/'):
                path=u.split('praywall.pages.dev/')[1].split('?')[0].split('#')[0] or 'index.html'
                f=os.path.join(ROOT,path)
                if os.path.isfile(f): return r.fulfill(status=200, content_type=mimetypes.guess_type(f)[0], body=open(f,'rb').read())
                return r.fulfill(status=404, body='')
        return r.abort()
    return router
with sync_playwright() as p:
    b=p.chromium.launch()
    LINESIDE=[('LIFF視窗',IOS+' Mobile/15E148 Safari Line/14.19.1 LIFF/1.0',True,''),('Android LINE內建瀏覽器',AND+' Line/14.19.1/IAB',False,"localStorage.setItem('pw.session',JSON.stringify({token:'IAB',expires:9e15}));")]
    for (lname,lua,lclient,lpre) in LINESIDE:
     for name,ua,extra in [('iPhone Safari',IOS+' Version/18.1 Mobile/15E148 Safari/604.1',''),
                               ('iPhone 主畫面App',IOS+' Mobile/15E148',"Object.defineProperty(navigator,'standalone',{get:()=>true});"),
                               ('Android Chrome',AND,''),
                               ('iPhone Safari 登入過',IOS+' Version/18.1 Mobile/15E148 Safari/604.1',"localStorage.setItem('pw.ever','1');"),('Android 主畫面App',AND,"window.matchMedia=(q)=>({matches:/standalone/.test(q),addEventListener(){},addListener(){}});")]:
             LOG.clear(); HO.clear(); opened=[]
             c=b.new_context(viewport={'width':390,'height':844}, user_agent=ua, locale='zh-TW', service_workers='block'); c.route('**/*',router_for(False, opened))
             c.add_init_script("try{localStorage.setItem('pw.oldchk','1');localStorage.setItem('pw.tour','99');localStorage.setItem('pw.tour.card','1');"+extra+"}catch(e){}")
             pg=c.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:80]))
             pg.goto('https://praywall.pages.dev/?tab=card'); pg.wait_for_timeout(2500)
             btn=pg.query_selector('[data-login]'); lineBtn=bool(pg.query_selector('.guest-note a[href*="liff.line.me"]'))
             pg.evaluate("document.getElementById('tour-mask')&&document.getElementById('tour-mask').remove()"); btn.click(force=True); pg.wait_for_timeout(1500)
             waiting=pg.evaluate("(document.querySelector('.solo h1')||{}).innerText||''")
             liffurl=[u for u in opened]+[pp.url for pp in c.pages[1:]]
             lu=next((u for u in liffurl if 'liff.line.me' in u), '')
             if not lu:   # iPhone 主畫面 App 改用 line://app/…（不經 liff.line.me）：用手機上記下的 ho 組出 LINE 那邊會打開的網址
                 lu='https://liff.line.me/2012412693-LFVpYPMf?ho='+pg.evaluate("localStorage.getItem('pw.ho')")+'&tab=card'
             ho=urllib.parse.parse_qs(urllib.parse.urlparse(lu).query).get('ho',[''])[0]
             # 在 LINE App 裏打開那個網址（LIFF 視窗，已登入）
             c2=b.new_context(viewport={'width':390,'height':844}, user_agent=lua, locale='zh-TW', service_workers='block'); c2.route('**/*',router_for(lclient, []))
             c2.add_init_script("try{localStorage.setItem('pw.oldchk','1');localStorage.setItem('pw.tour','99');localStorage.setItem('pw.tour.card','1');"+lpre+"}catch(e){}")
             p2=c2.new_page(); p2.goto(lu.replace('https://liff.line.me/2012412693-LFVpYPMf','https://praywall.pages.dev/')); p2.wait_for_timeout(3000)
             notice=p2.evaluate("(document.querySelector('.ho-done')||{}).innerText||''")[:30]
             c2.close()
             pg.wait_for_timeout(4000)
             st=pg.evaluate("JSON.stringify({sess:!!localStorage.getItem('pw.session'), me: typeof ME!=='undefined'&&ME?ME.displayName:null})")
             print(f"[{lname}] {name:16}| 有「在LINE裏打開」{lineBtn} | 按登入→ {waiting} | 開LINE網址帶ho {bool(ho)} | LINE裏提示: {notice.strip()} | 回來: {st} | 網頁密碼頁 {LOG.count('WEB-AUTHORIZE')} | errs {errs}")
             c.close()
    b.close()
