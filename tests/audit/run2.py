import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from harness import *
st=json.load(open(''+__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/state.json')); WID=st['WID']
LI=U('李姊妹'); WANG=U('王小明')
with sync_playwright() as P:
    B=P.chromium.launch()
    # ===== 李姊妹：從群組圖卡打開代禱牆（第一次用） =====
    L=Phone(P,B,'李姊妹','liff',LI,'李姊妹')
    L.go(f'?wall={WID}',2500)
    if L.has('#join'): ok('李姊妹','還沒加入：看到邀請頁＋加入按鈕')
    else: issue('李姊妹','沒有看到邀請頁', L.text()[:120])
    inv=L.text()
    if '趙六' in inv or '張三' in inv: issue('李姊妹','還沒加入就看得到名字（隱私）')
    else: ok('李姊妹','邀請頁不顯示名字')
    L.click('#join',2000)
    if L.has('#submit'): ok('李姊妹','加入後可以填名字')
    else: issue('李姊妹','加入後沒有填寫區', L.toast())
    L.click('[data-pick="三排"]'); L.fill('#names','孫八、周九 吳十'); L.click('#submit',2500)
    nm=[r[4] for r in dump()['代禱名單'] if r[2]==WID and r[6]==LI]
    if sorted(nm)==sorted(['孫八','周九','吳十']): ok('李姊妹','填 3 位（頓號、空白分隔）')
    else: issue('李姊妹','分隔名字結果不對', nm)
    # 自己可以刪自己填的，不能刪別人的
    rm_mine=L.pg.query_selector_all('#wall-list [data-del]')
    names_with_del=L.pg.eval_on_selector_all('#wall-list [data-del]','e=>e.map(x=>x.closest("li,.name,span")?.innerText||x.dataset.del)')
    L.check_errors('填名字')
    # 用後端直接試：刪別人的名字
    zid=[r[0] for r in dump()['代禱名單'] if r[2]==WID and r[4]=='趙六'][0]
    r=gas({'action':'removeName','idToken':f'tok:{LI}:李姊妹','wallId':WID,'entryId':zid})
    still=[x for x in dump()['代禱名單'] if x[0]==zid]
    if not r.get('ok') and still: ok('李姊妹','不能刪別人填的名字（後端擋）')
    else: issue('李姊妹','可以刪別人填的名字！', r.get('error'))
    r=gas({'action':'updateWall','idToken':f'tok:{LI}:李姊妹','wallId':WID,'wall':{'title':'被改了','groups':[{'name':'一排','from':'一排'}]}})
    if not r.get('ok'): ok('李姊妹','一般成員不能改代禱牆（後端擋）')
    else: issue('李姊妹','一般成員可以改代禱牆！')
    r=gas({'action':'deleteWall','idToken':f'tok:{LI}:李姊妹','wallId':WID})
    if not r.get('ok'): ok('李姊妹','一般成員不能刪代禱牆')
    else: issue('李姊妹','一般成員可以刪代禱牆！')
    r=gas({'action':'adminOverview','idToken':f'tok:{LI}:李姊妹'})
    if not r.get('ok'): ok('李姊妹','一般人看不到總管理')
    else: issue('李姊妹','一般人可以看總管理！')
    # 代禱卡：放上代禱牆（成員身分）
    L.go('?tab=card'); L.click('#card-edit'); L.pg.query_selector_all('[data-ci]')[0].fill('鄭十一'); L.click('#edit-save',1500)
    L.click('#card-towall')
    opts=L.pg.eval_on_selector_all('[data-wp]','e=>e.map(x=>x.dataset.wp)')
    if WID in opts: ok('李姊妹','放上代禱牆看得到參與的牆')
    else: issue('李姊妹','放上代禱牆看不到參與的牆', opts)
    if L.has('#tw-all'): issue('李姊妹','一般人看到「顯示其他代禱牆」')
    # 代禱牆分頁數量
    L.go('?tab=walls',2000)
    n=L.ev("(document.querySelector('[data-tab=walls] .n')||{}).textContent")
    if n=='1': ok('李姊妹','代禱牆分頁顯示 1 面')
    else: issue('李姊妹','代禱牆數量不對', n)
    L.check_errors('成員')
    # ===== 王小明：管理 =====
    A=Phone(P,B,'王小明','liff',WANG,'王小明')
    A.go(f'?manage={WID}',2500)
    if '李姊妹' in A.text('#d-members'): ok('王小明','管理頁看到成員李姊妹')
    else: issue('王小明','管理頁沒有成員', A.text('#d-members')[:100])
    # 把李姊妹設為協助管理
    A.click(f'[data-role="{LI}"]',1500)
    role=[r for r in dump()['參與紀錄'] if r[0]==LI and r[1]==WID]
    if role and role[0][5]=='admin': ok('王小明','設李姊妹為協助管理')
    else: issue('王小明','設協助管理失敗', role)
    r=gas({'action':'updateWall','idToken':f'tok:{LI}:李姊妹','wallId':WID,'wall':{'title':'小區福音代禱牆2026','groups':[{'name':g,'from':g} for g in ['一排','二排','三排','四排']],'allowAdd':False,'theme':'pom','tag':'','verse':'','desc':''}})
    if r.get('ok'): ok('李姊妹','協助管理可以編輯代禱牆')
    else: issue('李姊妹','協助管理不能編輯', r.get('error'))
    r=gas({'action':'deleteWall','idToken':f'tok:{LI}:李姊妹','wallId':WID})
    if not r.get('ok'): ok('李姊妹','協助管理不能刪除整面牆')
    else: issue('李姊妹','協助管理可以刪整面牆（應只有建立者）'); 
    # 名單管理：改名、搬排、刪除
    A.go(f'?manage={WID}',2500)
    t=A.text('#d-manage')
    if '孫八' in t: ok('王小明','名單管理看得到所有名字')
    else: issue('王小明','名單管理缺名字', t[:200])
    A.shot('manage')
    A.check_errors('管理')
    # 停止填寫
    A.click('#d-toggle',1500)
    w=[r for r in dump()['代禱牆'] if r[0]==WID][0]
    if w[8] in (False,'FALSE',0): ok('王小明','停止填寫')
    else: issue('王小明','停止填寫失敗', w[8])
    L.go(f'?wall={WID}',2500)
    if not L.has('#submit') and L.has('.closed-note'): ok('李姊妹','停止後看不到填寫區、有提示')
    else: issue('李姊妹','停止後仍可填寫', L.text()[:80])
    r=gas({'action':'addNames','idToken':f'tok:{LI}:李姊妹','wallId':WID,'group':'一排','names':['偷填']})
    if not r.get('ok'): ok('李姊妹','停止後後端也擋填寫')
    else: issue('李姊妹','停止後後端還能填！')
    A.go(f'?manage={WID}',2500); A.click('#d-toggle',1500)
    # 離開代禱牆（先把李姊妹改回成員）
    A.go(f'?manage={WID}',2500); A.click(f'[data-role="{LI}"]',1500)
    L.go(f'?wall={WID}',2500)
    if L.has('#leave'):
        L.click('#leave',300); L.click('#leave',2500)
        j=[r for r in dump()['參與紀錄'] if r[0]==LI and r[1]==WID]
        if not j: ok('李姊妹','離開代禱牆')
        else: issue('李姊妹','離開失敗')
        L.go(f'?wall={WID}',2500)
        if L.has('#join'): ok('李姊妹','離開後再打開變回邀請頁')
        else: issue('李姊妹','離開後再打開沒有回到邀請頁', L.text()[:80])
        kept=[r for r in dump()['代禱名單'] if r[2]==WID and r[6]==LI]
        ok('李姊妹',f'離開後她填的名字保留 {len(kept)} 筆（設計如此？）')
    else: issue('李姊妹','沒有「離開代禱牆」')
    L.check_errors('離開'); A.check_errors('管理2')
    # 個人資料：查看與刪除
    L.go('?mydata',2500)
    t=L.text()
    if '孫八' in t: ok('李姊妹','個人資料列出自己填的名字')
    else: issue('李姊妹','個人資料沒有列出填的名字', t[:150])
    if L.has('#del-me'):
        L.click('#del-me',300); L.click('#del-me',2500)
        d=dump()
        left=[r for r in d['代禱名單'] if r[6]==LI]+[r for r in d['代禱卡'] if r[0]==LI]+[r for r in d['參與紀錄'] if r[0]==LI]
        if not left: ok('李姊妹','刪除我的資料：名單、代禱卡、參與紀錄都刪了')
        else: issue('李姊妹','刪除後還有資料', left[:3])
    else: issue('李姊妹','個人資料沒有刪除按鈕')
    L.check_errors('個人資料')
    L.close(); A.close(); B.close()
print('ISSUES', len(ISSUES))
