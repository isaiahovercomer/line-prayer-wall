# 每日禱告提醒＋後台看使用者名字：Android Chrome 登入後跳出詢問 → 開啟 → 後端「通知」工作表 → pushTick 送出 → 設定頁改時間、測試、關閉；LINE 裏面只給說明；後台點使用者看到牆上列名
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from harness import *
FAKE = """(()=>{const reg={active:{},pushManager:{getSubscription:async()=>window.__sub||null,subscribe:async(o)=>(window.__sub={endpoint:'https://fcm.googleapis.com/fcm/send/'+(window.__ep||'abc'),options:{applicationServerKey:o.applicationServerKey.buffer},toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'B'+'a'.repeat(86),auth:'a'.repeat(22)}}},unsubscribe:async()=>{window.__sub=null;return true}})}};
Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{getRegistration:async()=>reg,register:async()=>reg,ready:Promise.resolve(reg)}});
const N=function(){};N.permission=localStorage.getItem('fake.perm')||'default';N.requestPermission=async()=>{N.permission='granted';localStorage.setItem('fake.perm','granted');return 'granted'};Object.defineProperty(window,'Notification',{configurable:true,value:N});})();"""
reset()
def session_for(name):
    r=gas({'action':'session','idToken':f'tok:{U(name)}:{name}'}); return r['session'] if isinstance(r.get('session'),str) else r
r=gas({'action':'session','idToken':f'tok:{U("林弟兄")}:林弟兄'}); print('session keys', list(r.keys()))
tok=r.get('token') or r.get('session'); exp=r.get('expires') or r.get('exp')
sess=json.dumps({'token':tok,'expires':int(time.time()*1000)+30*864e5,'name':'林弟兄','userId':U('林弟兄')})
with sync_playwright() as P:
    B=P.chromium.launch()
    # 先在牆上列名、代禱卡有名字
    w=gas({'action':'createWall','idToken':f'tok:{ADMIN}:管理員','wall':{'title':'台中一區福音牆','groups':['一排','二排'],'allow':True}})['wall']
    gas({'action':'joinWall','idToken':f'tok:{U("林弟兄")}:林弟兄','wallId':w['id']})
    gas({'action':'addNames','idToken':f'tok:{U("林弟兄")}:林弟兄','wallId':w['id'],'group':'一排','names':['王大明','陳美玲']})
    X=Phone(P,B,'林弟兄','chrome',U('林弟兄'),'林弟兄',pre=f"localStorage.removeItem('pw.push.ask');localStorage.setItem('pw.session',{json.dumps(sess)});localStorage.setItem('pw.visit.day',new Date().toISOString().slice(0,10));")
    X.ctx.add_init_script(FAKE)
    X.go('?tab=card',5000)
    if X.has('.rm-sheet'): ok('林弟兄','登入後跳出「要開啟每日禱告提醒嗎？」')
    else: issue('林弟兄','沒有跳出提醒詢問', X.text()[:200])
    X.shot('rm-ask')
    X.ev("document.querySelector('#rm-t').value='06:30'"); X.click('#rm-go',2500)
    print('toast:', X.toast())
    rows=dump().get('通知',[]); print('通知工作表:', [r[:2]+r[5:9] for r in rows])
    if len(rows)==2 and rows[1][5]=='06:30': ok('林弟兄','後端記下 06:30')
    else: issue('林弟兄','後端沒有記下提醒', rows)
    # 再打開不會再問
    X.go('?tab=card',4500)
    if X.has('.rm-sheet'): issue('林弟兄','開啟後又再問一次')
    else: ok('林弟兄','開啟後不再詢問')
    # 設定頁：改時間、測試
    X.click('#rm-link',1200); X.shot('rm-page'); print('設定頁:', X.text()[:160].replace('\n',' '))
    X.ev("document.querySelector('#rm-t').value='21:05'"); X.click('#rm-save',2000)
    rows=dump()['通知']; print('改時間後:', rows[1][5])
    X.click('#rm-test',2000); print('測試 toast:', X.toast())
    pushes=json.loads(urllib.request.urlopen(EMU+'/__pushes').read()); print('已送出:', [p['payload'] for p in pushes])
    if pushes and '位' in pushes[-1]['payload']['body'] or '代禱卡' in pushes[-1]['payload']['body']: ok('林弟兄','測試通知送出，內容不含名字' if '王大明' not in json.dumps(pushes,ensure_ascii=False) else '含名字!')
    X.check_errors('提醒')
    # 後台：點使用者看列名
    M=Phone(P,B,'管理員','liff',ADMIN,'管理員')
    M.go('?tab=walls',3500); M.click('[data-tab="admin"]',3000); M.click('[data-at="users"]',2500)
    M.ev(f"[...document.querySelectorAll('[data-uo]')].find(b=>b.dataset.uo=='{U('林弟兄')}').click()"); M.pg.wait_for_timeout(2500)
    d=M.text('.au-detail'); print('使用者細節:', d.replace('\n',' ')[:200]); M.shot('au-detail')
    if '王大明' in d and '陳美玲' in d and '台中一區福音牆' in d: ok('管理員','點使用者看到他在牆上列的名字')
    else: issue('管理員','使用者細節沒有名字', d)
    if '21:05' in d: ok('管理員','看得到提醒時間')
    M.click('[data-at="dash"]',2000); print('KPI:', M.text('.manage-kpi').replace('\n',' ')[-60:])
    M.click('[data-at="walls"]',2500); M.click('[data-peek]',1200); wn=M.text('.w-names'); print('牆的名字:', wn.replace('\n',' '))
    if '王大明' in wn: ok('管理員','代禱牆「看名字」展開名單')
    else: issue('管理員','代禱牆看不到名字', wn)
    M.shot('ad-peek'); M.check_errors('後台')
    # LINE 裏面：只說明，不呼叫通知
    L=Phone(P,B,'張姊妹','liff',U('張姊妹'),'張姊妹',pre="localStorage.removeItem('pw.push.ask');"); L.ctx.add_init_script(FAKE)
    L.go('?tab=card',5000); t_=L.text('.rm-sheet') if L.has('.rm-sheet') else ''
    print('LINE 內:', t_.replace('\n',' ')[:120])
    if 'LINE' in t_: ok('張姊妹','LINE 裏面說明要用瀏覽器或主畫面')
    else: issue('張姊妹','LINE 裏面沒有說明', t_)
    L.check_errors('LINE')
    # 一般人不能叫 adminUser
    r=gas({'action':'adminUser','idToken':f'tok:{U("張姊妹")}:張姊妹','uid':U('林弟兄')}); print('一般人 adminUser:', r.get('ok'), r.get('error'))
    # 排程：把時間改到現在，跑 pushTick
    import datetime
    now=(datetime.datetime.now(datetime.UTC).replace(tzinfo=None)+datetime.timedelta(hours=8)-datetime.timedelta(minutes=3)).strftime('%H:%M')
    gas({'action':'pushSettings','session':tok,'endpoint':'https://fcm.googleapis.com/fcm/send/abc','time':now})
    n0=len(json.loads(urllib.request.urlopen(EMU+'/__pushes').read()))
    urllib.request.urlopen(EMU+'/__tick').read(); urllib.request.urlopen(EMU+'/__tick').read()
    n1=len(json.loads(urllib.request.urlopen(EMU+'/__pushes').read()))
    print('pushTick 送出', n1-n0, '則；最後送出', dump()['通知'][1][10])
    if n1-n0==1: ok('排程','時間到送一次，同一天不重送')
    else: issue('排程','pushTick 次數不對', n1-n0)
    # 關閉
    X.go('?tab=card',3000); X.click('#rm-link',1200); X.click('#rm-off',400); X.click('#rm-off',2000)
    print('關閉後通知列數', len(dump().get('通知',[]))-1)
    if len(dump().get('通知',[]))==1: ok('林弟兄','關閉後後端刪除')
    else: issue('林弟兄','關閉後沒刪')
    X.check_errors('關閉')
    B.close()
print('ISSUES', len(ISSUES))
