# 總管理後台：5 個人從不同城市登入 → 登入紀錄、儀表板、地圖、使用者、登入紀錄頁；一般人不能看
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from harness import *
reset()
people=[('王小明','liff',{'country':'TW','city':'Taichung','lat':24.1,'lon':120.7}),('李姊妹','iab',{'country':'TW','city':'Taipei','lat':25.0,'lon':121.5}),('陳弟兄','liff',{'country':'TW','city':'Kaohsiung','lat':22.6,'lon':120.3}),('Mary','desktop',{'country':'US','city':'Anaheim','lat':33.8,'lon':-117.9}),('張伯伯','liff',{'country':'TW','city':'Taichung','lat':24.2,'lon':120.7})]
with sync_playwright() as P:
    B=P.chromium.launch()
    for n,k,g in people:
        kind='liff' if k!='liff' else 'liff'
        X=Phone(P,B,n,'liff',U(n),n); X.geo=g
        X.go('?tab=card',2000)
        X.pg.wait_for_timeout(5500)   # 等 recordVisit
        if n in ('王小明','陳弟兄'):
            X.click('#card-edit'); X.pg.query_selector_all('[data-ci]')[0].fill(n+'的朋友'); X.click('#edit-save',1200)
        X.check_errors('ping'); X.close()
    vis=dump().get('登入紀錄',[])
    print('登入紀錄筆數', len(vis)-1, vis[1:3])
    M=Phone(P,B,'管理員','liff',ADMIN,'管理員')
    M.go('?tab=walls',3500); M.click('[data-tab="admin"]',3500)
    for tab in ['dash','map','users','log','walls']:
        M.click(f'[data-at="{tab}"]',2500); M.pg.screenshot(path=f'/tmp/ad-{tab}.png', full_page=True)
        print(tab, M.text('#manage-pane')[:160].replace('\n',' ') if tab!='walls' else M.text()[:80].replace('\n',' '))
    M.click('[data-at="users"]',1500); M.click('[data-uo]',800); print('展開使用者:', M.text('.au-log')[:120])
    M.check_errors('後台')
    # 一般人不能看
    r=gas({'action':'adminUsage','idToken':f'tok:{U("李姊妹")}:李姊妹'}); print('一般人 adminUsage:', r.get('ok'), r.get('error'))
    B.close()
