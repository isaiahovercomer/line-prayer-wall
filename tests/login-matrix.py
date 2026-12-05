# 登入矩陣測試：各種手機瀏覽器／LINE 內建瀏覽器／LIFF × 各種入口 × 後端狀況，確認都登入得進去、不出現 LIFF 400 或「登入沒有完成」
# 用法：python3 tests/login-matrix.py 0 1（可分成多份平行跑：python3 tests/login-matrix.py 0 6 … 5 6）
import json, base64, os, mimetypes, urllib.parse, sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATS=['家人','親戚','好友','同事(學)','鄰居','聖徒','馬路']
OLDN={"days":[{"cat":c,"names":(['王伯伯','李阿姨']+['']*10 if i==0 else ['']*12)} for i,c in enumerate(CATS)]}
NENC=base64.urlsafe_b64encode(json.dumps(OLDN,ensure_ascii=False).encode()).decode().rstrip('=')
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
AND='Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko)'
UAS={
 'LINE內建 iOS':IOS+' Mobile/15E148 Safari Line/14.19.1',
 'LINE內建 Android':AND+' Chrome/130.0 Mobile Safari/537.36 Line/14.19.1/IAB',
 'LIFF iOS':IOS+' Mobile/15E148 Safari Line/14.19.1 LIFF/1.0',
 'LIFF Android':AND+' Chrome/130.0 Mobile Safari/537.36 Line/14.19.1 LIFF/1.0',
 'iPhone Safari':IOS+' Version/18.1 Mobile/15E148 Safari/604.1',
 'iPhone Chrome':IOS+' CriOS/131.0 Mobile/15E148 Safari/604.1',
 'iPhone Edge':IOS+' EdgiOS/131.0 Mobile/15E148 Safari/605.1.15',
 'Android Chrome':AND+' Chrome/130.0 Mobile Safari/537.36',
 'Samsung 瀏覽器':AND+' SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
 'Android Firefox':'Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0',
 '電腦 Chrome':None,
 '電腦 Edge':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
}
ENTRIES={
 '首頁':'https://praywall.pages.dev/',
 '代禱卡':'https://praywall.pages.dev/?tab=card',
 '代禱牆連結':'https://praywall.pages.dev/?wall=W1',
 '舊站轉來':f'https://praywall.pages.dev/#n={NENC}&s=ABCDEFGHJKLMNPQRSTUV',
 '舊站同步連結':f'https://praywall.pages.dev/?tab=card&sync=ABCDEFGHJKLMNPQRSTUV',
 'LIFF網址轉來':'https://praywall.pages.dev/?liff.state=%3Ftab%3Dcard',
 'LIFF登入回來沒接上':'https://praywall.pages.dev/?tab=card&code=LIFFC&state=x&liffClientId=2012412693&liffRedirectUri=x',
}
CONFIGS=['正常','Google很慢','Google失敗','手機留舊紀錄']
def fake_liff(in_client):
    return """window.liff={init:async()=>{},isLoggedIn:()=>%s,isInClient:()=>%s,logout:()=>{},
getDecodedIDToken:()=>({exp:Math.floor(Date.now()/1000)+3600}),
login:(o)=>{const r=(o&&o.redirectUri)||location.href; location.href='https://access.line.me/liff-login?r='+encodeURIComponent(r);},
getIDToken:()=>%s,isApiAvailable:()=>true,getContext:()=>({type:'none'}),shareTargetPicker:async()=>true};""" % (('true','true',"'tok'") if in_client else ('false','false','null'))
def run(b, un, en, cfg):
    ua=UAS[un]; in_client = un.startswith('LIFF')
    log={'authorize':0,'liff400':0,'liffret':0,'toLineApp':0,'nav':0}
    held=[]
    def router(r):
        u=r.request.url
        if 'static.line-scdn.net' in u: return r.fulfill(status=200, content_type='text/javascript', body=fake_liff(in_client))
        if 'script.google.com' in u:
            body=json.loads(r.request.post_data or '{}'); a=body.get('action')
            if a=='loginConfig':
                if cfg=='Google很慢': held.append(r); return
                if cfg=='Google失敗': return r.abort()
                out={"ok":True,"webLogin":True}
            elif a=='lineCode': out={"ok":True,"token":"T","expires":9e15}
            elif a=='session': out={"ok":True,"token":"T","expires":9e15}
            elif a=='boot': out={"ok":True,"me":{"userId":"U","displayName":"測試弟兄"},"created":[],"card":{"days":[{"cat":c,"names":['鄒志中']} for c in CATS]},"onWall":{},"walls":[]}
            elif a=='wall': out={"ok":True,"wall":{"id":"W1","title":"測試牆","groups":["一排"],"theme":"pom","open":True,"list":[{"name":"一排","names":[]}],"total":0,"canManage":False},"joined":True}
            elif a=='claimOld': out={"ok":True,"found":False}
            elif a=='saveCard': out={"ok":True,"card":body['card']}
            else: out={"ok":True}
            if 'idToken' in body and a!='session': out=dict(out,newSession={"token":"N","expires":9e15})
            return r.fulfill(status=200, content_type='application/json', body=json.dumps(out))
        if u.startswith('https://access.line.me/oauth2/v2.1/authorize'):
            log['authorize']+=1; q=urllib.parse.parse_qs(urllib.parse.urlparse(u).query)
            return r.fulfill(status=302, headers={'location':'https://praywall.pages.dev/?code=WEB123&state='+q['state'][0]})
        if u.startswith('https://access.line.me/liff-login'):
            if 'Line/' in (ua or '') and 'LIFF/' not in (ua or ''): log['liff400']+=1; return r.fulfill(status=400, content_type='text/html', body='<h1>400 Bad Request</h1>')
            log['liffret']+=1; red=urllib.parse.parse_qs(urllib.parse.urlparse(u).query)['r'][0]
            return r.fulfill(status=302, headers={'location': red+('&' if '?' in red else '?')+'code=LIFFC&state=x&liffClientId=2012412693'})   # 最壞情況：回來了但 LIFF 沒接上
        if u.startswith('https://liff.line.me/'):
            log['toLineApp']+=1; return r.fulfill(status=200, content_type='text/html', body='<h1>LINE App</h1>')   # 交給 LINE App（在那裡會自動登入）
        if u.startswith('https://shc5556-hsinhua.github.io/'):
            return r.fulfill(status=404, body='')
        if u.startswith('https://praywall.pages.dev/'):
            path=u.split('praywall.pages.dev/')[1].split('?')[0].split('#')[0] or 'index.html'
            f=os.path.join(ROOT,path)
            if os.path.isfile(f): return r.fulfill(status=200, content_type=mimetypes.guess_type(f)[0], body=open(f,'rb').read())
            return r.fulfill(status=404, body='')
        return r.abort()
    kw={'viewport':{'width':390,'height':844},'locale':'zh-TW'}
    if ua: kw['user_agent']=ua
    kw['service_workers']='block'; c=b.new_context(**kw); c.route('**/*',router)
    init="try{localStorage.setItem('pw.tour.card','1');localStorage.setItem('pw.tour','99');localStorage.setItem('pw.oldchk','1');"
    if cfg=='手機留舊紀錄': init+="if(!localStorage.getItem('pw.x')){localStorage.setItem('pw.x','1');localStorage.setItem('pw.weblogin','0');localStorage.setItem('pw.weblogin.at',String(Date.now()));}"
    c.add_init_script(init+"}catch(e){}")
    pg=c.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)[:80]))
    pg.on('framenavigated', lambda f: log.__setitem__('nav',log['nav']+1) if f==pg.main_frame else None)
    def state():
        try: return json.loads(pg.evaluate("JSON.stringify({me: typeof ME!=='undefined'&&ME?ME.displayName:null, sess: !!localStorage.getItem('pw.session'), h1:(document.querySelector('h1')||{}).innerText||'', lineapp: document.body.innerText.startsWith('LINE App')})"))
        except Exception as e: return {'err':str(e)[:50]}
    try: pg.goto(ENTRIES[en])
    except Exception as e: errs.append('goto '+str(e)[:50])
    pg.wait_for_timeout(3500)
    st=state(); pressed=False
    if not st.get('sess') and not st.get('lineapp') and not st.get('err'):
        try: pg.evaluate("loginNow('card')"); pressed=True
        except Exception as e: pass
        pg.wait_for_timeout(7000 if cfg=='Google很慢' else 4000)
        st=state()
    c.close()
    badh1 = any(k in (st.get('h1') or '') for k in ['沒有完成','無法','打不開'])
    ok = (st.get('sess') or st.get('lineapp') or log['toLineApp']>0) and log['liff400']==0 and not badh1 and not errs and log['nav']<14
    res = '已登入' if st.get('sess') else ('交給LINE App' if (st.get('lineapp') or log['toLineApp']) else (st.get('h1') or st.get('err') or '?'))
    return ok, f"{un:14}|{en:10}|{cfg:6}| {res}{' (按了登入)' if pressed else ''} | 網頁授權{log['authorize']} LIFF登入{log['liffret']} 400:{log['liff400']} 導頁{log['nav']} {errs[:1] if errs else ''}"
part=int(sys.argv[1]); nparts=int(sys.argv[2])
jobs=[]
for un in UAS:
    for en in ENTRIES:
        cfgs = CONFIGS if un in ('LINE內建 iOS','LINE內建 Android','iPhone Safari','iPhone Chrome','Android Chrome','Samsung 瀏覽器') else ['正常']
        for cfg in cfgs: jobs.append((un,en,cfg))
jobs=jobs[part::nparts]
with sync_playwright() as p:
    b=p.chromium.launch(); fails=0
    for un,en,cfg in jobs:
        try: ok,line=run(b,un,en,cfg)
        except Exception as e: ok,line=False,f"{un}|{en}|{cfg}| EXC {str(e)[:80]}"
        if not ok: fails+=1
        print(('✓ ' if ok else '✗ ')+line, flush=True)
    print('PARTFAILS',fails); b.close()
