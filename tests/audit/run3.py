import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from harness import *
reset()
WANG=U('王小明'); CHEN=U('陳弟兄')
# 先用後端建一面牆＋幾個名字
w=gas({'action':'createWall','idToken':f'tok:{WANG}:王小明','wall':{'title':'測試代禱牆','groups':[{'name':'一排'},{'name':'二排'}],'allowAdd':True,'theme':'olive'}})['wall']; WID=w['id']
gas({'action':'joinWall','idToken':f'tok:{CHEN}:陳弟兄','wallId':WID})
gas({'action':'addNames','idToken':f'tok:{CHEN}:陳弟兄','wallId':WID,'group':'一排','names':['甲','乙','丙']})
with sync_playwright() as P:
    B=P.chromium.launch()
    # ===== 王小明：名單管理 =====
    A=Phone(P,B,'王小明','liff',WANG,'王小明')
    A.go(f'?manage={WID}',2500)
    ids=A.pg.eval_on_selector_all('[data-ms]','e=>e.map(x=>x.dataset.ms)')
    # 改名＋換排
    A.click(f'[data-me="{ids[0]}"]'); A.fill('#me-name','甲甲'); A.pg.select_option('#me-group','二排'); A.click('#me-save',1500)
    r=[x for x in dump()['代禱名單'] if x[0]==ids[0]][0]
    if r[4]=='甲甲' and r[3]=='二排': ok('王小明','改名＋換排')
    else: issue('王小明','改名換排失敗', r)
    # 搬排（多選）
    A.click(f'[data-ms="{ids[1]}"]',300)
    A.pg.eval_on_selector(f'[data-ms="{ids[1]}"]','e=>{e.checked=true;e.dispatchEvent(new Event("change"))}'); A.pg.wait_for_timeout(300)
    A.pg.select_option('#m-move','二排'); A.pg.wait_for_timeout(1500)
    r=[x for x in dump()['代禱名單'] if x[0]==ids[1]][0]
    if r[3]=='二排': ok('王小明','勾選後搬到別的排')
    else: issue('王小明','搬排失敗', r)
    # 刪除（要按兩次確認）
    A.pg.eval_on_selector(f'[data-ms="{ids[2]}"]','e=>{e.checked=true;e.dispatchEvent(new Event("change"))}'); A.pg.wait_for_timeout(300)
    A.click('#m-del',300); A.click('#m-del',1500)
    if not [x for x in dump()['代禱名單'] if x[0]==ids[2]]: ok('王小明','勾選刪除（二次確認）')
    else: issue('王小明','刪除失敗')
    # 搜尋
    A.fill('#m-q','甲'); A.pg.dispatch_event('#m-q','input'); A.pg.wait_for_timeout(300)
    if A.pg.eval_on_selector_all('[data-ms]','e=>e.length')==1: ok('王小明','名單搜尋')
    else: issue('王小明','名單搜尋結果不對')
    # 移除成員
    A.go(f'?manage={WID}',2500)
    A.pg.eval_on_selector(f'[data-us="{CHEN}"]','e=>{e.checked=true;e.dispatchEvent(new Event("change"))}'); A.pg.wait_for_timeout(300)
    A.click('#u-del',300); A.click('#u-del',1500)
    if not [x for x in dump()['參與紀錄'] if x[0]==CHEN and x[1]==WID]: ok('王小明','移除成員')
    else: issue('王小明','移除成員失敗')
    A.check_errors('名單管理')
    # 不存在的代禱牆連結
    A.go('?wall=Wnotexist000',2500)
    t=A.text()
    if '找不到' in t or 'not found' in t.lower() or '刪除' in t: ok('王小明','不存在的代禱牆顯示「找不到」')
    else: issue('王小明','不存在的代禱牆沒有清楚提示', t[:150])
    A.check_errors('不存在的牆')
    # 刪除代禱牆
    w2=gas({'action':'createWall','idToken':f'tok:{WANG}:王小明','wall':{'title':'要刪的牆','groups':[{'name':'一排'}]}})['wall']
    A.go(f'?manage={w2["id"]}',2500); A.click('#d-del',300); A.click('#d-del',1500)
    if not [x for x in dump()['代禱牆'] if x[0]==w2['id']]: ok('王小明','刪除整面代禱牆')
    else: issue('王小明','刪除代禱牆失敗')
    A.go(f'?wall={w2["id"]}',2500)
    t=A.text()
    if '找不到' in t or '刪除' in t: ok('王小明','打開已刪除的牆有提示')
    else: issue('王小明','打開已刪除的牆沒提示', t[:120])
    A.check_errors('刪除牆')
    A.close()
    # ===== 管理員 =====
    M=Phone(P,B,'管理員','liff',ADMIN,'管理員')
    M.go('?tab=walls',2500)
    n=M.ev("(document.querySelector('[data-tab=walls] .n')||{}).textContent")
    if n and int(n)>=1: ok('管理員',f'代禱牆分頁看得到全部 {n} 面')
    else: issue('管理員','管理員看不到全部牆', n)
    if M.has('[data-tab=mine]'): M.click('[data-tab=mine]',1500)
    M.go('?admin',2500)
    t=M.text()
    if '統計' in t or '代禱卡' in t: ok('管理員','總管理頁有統計')
    else: issue('管理員','總管理頁打不開', t[:150])
    M.check_errors('總管理')
    M.close()
    # ===== 吳姊妹：iPhone Safari 第一次（沒登入） =====
    G=Phone(P,B,'吳姊妹(Safari)','safari')
    G.go('?tab=card',2500)
    if G.has('[data-login]'): ok('吳姊妹(Safari)','沒登入：顯示登入按鈕')
    else: issue('吳姊妹(Safari)','沒有登入按鈕', G.text()[:120])
    G.click('#card-edit'); G.pg.query_selector_all('[data-ci]')[0].fill('手機名單一'); G.click('#edit-save',1200)
    gc=G.ev("localStorage.getItem('pw.guest.card')")
    if gc and '手機名單一' in gc: ok('吳姊妹(Safari)','沒登入也能先存在這支手機')
    else: issue('吳姊妹(Safari)','沒登入時名單沒存在手機', gc)
    G.go('?tab=card',2000)
    if '手機名單一' in G.text(): ok('吳姊妹(Safari)','重開後手機名單還在')
    else: issue('吳姊妹(Safari)','重開後手機名單不見')
    G.click('#card-towall',800)
    if '登入' in G.text() or '登入' in G.toast(): ok('吳姊妹(Safari)','沒登入按放上代禱牆會請他登入')
    else: issue('吳姊妹(Safari)','沒登入按放上代禱牆沒有提示', G.toast())
    # 用 LINE App 登入
    G.go('?tab=card',2000); G.click('[data-login]',1200)
    lu=next((u for u in G.ext+[p.url for p in G.ctx.pages[1:]] if 'liff.line.me' in u),'')
    ho=urllib.parse.parse_qs(urllib.parse.urlparse(lu).query).get('ho',[''])[0]
    WU=U('吳姊妹')
    L=Phone(P,B,'吳姊妹(LINE)','liff',WU,'吳姊妹')
    L.go(lu.split('liff.line.me/')[1].split('?',1)[1].join(['?','']) if False else '?'+lu.split('?',1)[1],3500)
    if L.has('.ho-done'): ok('吳姊妹(LINE)','LINE 裏顯示「登入好了」')
    else: issue('吳姊妹(LINE)','LINE 裏沒有登入好了提示')
    G.pg.wait_for_timeout(4500)
    card=[x for x in dump()['代禱卡'] if x[0]==WU]
    if G.ev("!!localStorage.getItem('pw.session')"): ok('吳姊妹(Safari)','回到 Safari 自動登入')
    else: issue('吳姊妹(Safari)','Safari 沒有登入')
    G.go('?tab=card',3000)
    card=[x for x in dump()['代禱卡'] if x[0]==WU]
    if card and '手機名單一' in card[0][2]: ok('吳姊妹','登入前存在手機的名單合併進帳號')
    else: issue('吳姊妹','手機名單沒合併進帳號', card)
    G.check_errors('Safari 訪客'); L.check_errors('LINE 配對')
    G.close(); L.close()
    # ===== 舊站搬家：張伯伯 =====
    import base64
    CATS=['家人','親戚','好友','同事(學)','鄰居','聖徒','馬路']
    old={"days":[{"cat":c,"names":(['舊名單甲','舊名單乙']+['']*10 if i==2 else ['']*12)} for i,c in enumerate(CATS)]}
    enc=base64.urlsafe_b64encode(json.dumps(old,ensure_ascii=False).encode()).decode().rstrip('=')
    Z=Phone(P,B,'張伯伯(LINE)','liff',U('張伯伯'),'張伯伯')
    Z.go(f'#old=1&n={enc}',4000)
    t=Z.text()
    c=[x for x in dump()['代禱卡'] if x[0]==U('張伯伯')]
    if c and '舊名單甲' in c[0][2]: ok('張伯伯','從舊站來（在 LINE 裏）自動把舊名單搬進帳號')
    else:
        if Z.has('#mv-sync'): Z.click('#mv-sync',3000); c=[x for x in dump()['代禱卡'] if x[0]==U('張伯伯')]
        if c and '舊名單甲' in c[0][2]: ok('張伯伯','從舊站來，按同步後搬進帳號')
        else: issue('張伯伯','舊名單沒搬進帳號', t[:150])
    Z.go('',2500)
    if Z.has('#mv-sync') or '搬家了' in Z.text(): issue('張伯伯','同步完成後再打開，還一直出現搬家畫面')
    else: ok('張伯伯','同步完成後不再出現搬家畫面')
    Z.check_errors('舊站搬家'); Z.close()
    # ===== 開展隊「加到代禱卡」 =====
    O=Phone(P,B,'開展隊員','liff',U('開展隊員'),'開展隊員')
    imp={"days":[{"cat":c,"names":(['路人甲','路人乙'] if i==0 else [])} for i,c in enumerate(CATS)]}
    code='GIA1.'+base64.urlsafe_b64encode(json.dumps(imp,ensure_ascii=False).encode()).decode().rstrip('=')
    O.go(f'?tab=card&from=outreach&import={code}',4000)
    c=[x for x in dump()['代禱卡'] if x[0]==U('開展隊員')]
    if c and '路人甲' in json.loads(c[0][2])['days'][6]['names']: ok('開展隊員','開展隊名單加到「馬路」')
    else: issue('開展隊員','開展隊名單沒加到馬路', c[:1])
    O.check_errors('開展隊'); 
    # ===== 英文介面、深色 =====
    O.go('?tab=card',2000)
    btn=O.pg.query_selector('button:has-text("中 / EN")')
    if btn: btn.click(); O.pg.wait_for_timeout(800)
    t=O.text()
    zh=[w for w in ['編輯名單','放上代禱牆','我的代禱卡','貼上名字'] if w in t]
    if not zh: ok('開展隊員','切換英文後主要按鈕都是英文')
    else: issue('開展隊員','英文介面還有中文', zh)
    O.go('?tab=new',1500); t=O.text()
    zh=[w for w in ['代禱牆名稱','標語','經文','說明','排'] if w in t]
    if zh: issue('開展隊員','英文介面建立頁還有中文', zh)
    O.go('?tab=walls',1500); O.check_errors('英文')
    O.close(); B.close()
print('ISSUES', len(ISSUES))
