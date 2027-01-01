import json, os, mimetypes, subprocess, time, urllib.request, urllib.parse, re
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EMU='http://127.0.0.1:8790'
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
AND='Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
UA={'liff':IOS+' Mobile/15E148 Safari Line/14.19.1 LIFF/1.0','iab':AND+' Line/14.19.1/IAB','safari':IOS+' Version/18.1 Mobile/15E148 Safari/604.1','chrome':AND,'desktop':None}
ISSUES=[]
import hashlib
def U(name): return 'U'+hashlib.md5(name.encode()).hexdigest()
ADMIN=U('admin')
def issue(persona, what, detail=''):
    ISSUES.append((persona, what, detail)); print(f'  ✗ [{persona}] {what} {detail}', flush=True)
def ok(persona, what): print(f'  ✓ [{persona}] {what}', flush=True)
def dump(): return json.loads(urllib.request.urlopen(EMU+'/__dump').read())
def reset(): urllib.request.urlopen(EMU+'/__reset').read()
def gas(body): return json.loads(urllib.request.urlopen(urllib.request.Request(EMU, data=json.dumps(body).encode(), method='POST')).read())
def fake_liff(uid, name, in_client, logged, ctx_type='group'):
    tok = f"'tok:{uid}:{name}'" if logged else 'null'
    return f"""window.__liff={{shares:[],sent:[],opened:[],closed:0,logins:0}};
window.liff={{init:async()=>{{}},isLoggedIn:()=>{str(logged).lower()},isInClient:()=>{str(in_client).lower()},
getIDToken:()=>{tok},getDecodedIDToken:()=>({{exp:Math.floor(Date.now()/1000)+3600,name:'{name}',sub:'{uid}'}}),
login:(o)=>{{window.__liff.logins++;}},logout:()=>{{}},getContext:()=>({{type:'{ctx_type}'}}),
isApiAvailable:(n)=>{str(in_client).lower()},shareTargetPicker:async(m)=>{{window.__liff.shares.push(m);return {{status:'success'}};}},
sendMessages:async(m)=>{{window.__liff.sent.push(m);}},openWindow:(o)=>{{window.__liff.opened.push(o.url)}},closeWindow:()=>{{window.__liff.closed++}},
permission:{{query:async()=>({{state:'granted'}}),requestAll:async()=>{{}}}}}};"""
class Phone:
    def __init__(self, P, browser, persona, kind, uid=None, name=None, logged=True, pre=''):
        self.persona=persona; self.kind=kind; self.uid=uid; self.name=name; self.geo={'country':'TW','city':'Taichung','lat':24.1,'lon':120.7}
        in_client = kind=='liff'; self.ext=[]; self.errs=[]; self.cons=[]
        kw={'viewport':{'width':390,'height':844},'locale':'zh-TW','service_workers':'block'}
        if UA[kind]: kw['user_agent']=UA[kind]
        if kind=='desktop': kw['viewport']={'width':1200,'height':900}
        self.ctx=browser.new_context(**kw)
        liffjs=fake_liff(uid or '', name or '', in_client, logged and in_client)
        def router(r):
            u=r.request.url
            if 'static.line-scdn.net' in u: return r.fulfill(status=200, content_type='text/javascript', body=liffjs)
            if 'script.google.com' in u:
                try:
                    data=urllib.request.urlopen(urllib.request.Request(EMU, data=(r.request.post_data or '{}').encode(), method='POST')).read()
                    return r.fulfill(status=200, content_type='application/json', body=data)
                except Exception as e: return r.fulfill(status=500, body=str(e))
            if u.split('?')[0]=='https://praywall.pages.dev/geo':
                return r.fulfill(status=200, content_type='application/json', body=json.dumps(self.geo))
            if u.startswith('https://praywall.pages.dev/'):
                path=urllib.parse.unquote(u.split('praywall.pages.dev/')[1].split('?')[0].split('#')[0]) or 'index.html'
                f=os.path.join(ROOT,path)
                if os.path.isdir(f): f=os.path.join(f,'index.html')
                if not os.path.exists(f) and os.path.exists(f+'.html'): f=f+'.html'
                if os.path.isfile(f): return r.fulfill(status=200, content_type=mimetypes.guess_type(f)[0] or 'text/html', body=open(f,'rb').read())
                return r.fulfill(status=404, body='')
            self.ext.append(u)
            if any(h in u for h in ['liff.line.me','access.line.me','line.me/R','line.me/ti','isaiahovercomer.github.io','shc5556-hsinhua']): return r.fulfill(status=200, content_type='text/html', body='<h1>EXT</h1>')
            return r.abort()
        self.ctx.route('**/*', router)
        self.ctx.add_init_script("try{localStorage.setItem('pw.oldchk','1');localStorage.setItem('pw.tour','99');localStorage.setItem('pw.tour.card','1');sessionStorage.setItem('pw.oldtry','1');localStorage.setItem('pw.push.ask','never');"+pre+"}catch(e){}")
        self.pg=self.ctx.new_page()
        self.pg.on('pageerror', lambda e: self.errs.append(str(e)[:160]))
        self.pg.on('console', lambda m: self.cons.append(m.text[:160]) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to load resource' not in m.text else None)
        self.pg.on('dialog', lambda d: (self.errs.append('DIALOG:'+d.message[:80]), d.accept()))
    def go(self, q='', wait=1800):
        self.pg.goto('https://praywall.pages.dev/'+q); self.pg.wait_for_timeout(wait)
    def ev(self, js): return self.pg.evaluate(js)
    def click(self, sel, wait=700, force=True):
        self.pg.wait_for_selector(sel, state='attached', timeout=4000); self.pg.eval_on_selector(sel, 'e=>{e.scrollIntoView({block:"center"}); e.click();}'); self.pg.wait_for_timeout(wait)
    def fill(self, sel, v): self.pg.fill(sel, v)
    def text(self, sel='#app'):
        try: return self.pg.inner_text(sel, timeout=2000)
        except Exception: return ''
    def has(self, sel): return self.pg.query_selector(sel) is not None
    def toast(self): return self.ev("($('toast')||{}).innerText||''")
    def shot(self, name): self.pg.screenshot(path=f'/tmp/{name}.png', full_page=True)
    def check_errors(self, label):
        e=[x for x in self.errs]; c=[x for x in self.cons]
        if e: issue(self.persona, f'{label}: JS 錯誤', e[:3])
        if c: issue(self.persona, f'{label}: console 錯誤', c[:3])
        self.errs.clear(); self.cons.clear()
    def close(self): self.ctx.close()
