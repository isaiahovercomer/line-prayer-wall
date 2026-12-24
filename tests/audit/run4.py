import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from harness import *
reset()
WANG=U('王小明'); CHEN=U('陳弟兄')
tk=lambda u,n: f'tok:{u}:{n}'
w=gas({'action':'createWall','idToken':tk(WANG,'王小明'),'wall':{'title':'排名測試','groups':[{'name':'一排'},{'name':'二排'},{'name':'三排'}],'allowAdd':True}})['wall']; WID=w['id']
gas({'action':'joinWall','idToken':tk(CHEN,'陳弟兄'),'wallId':WID})
gas({'action':'addNames','idToken':tk(CHEN,'陳弟兄'),'wallId':WID,'group':'一排','names':['甲','乙']})
gas({'action':'addNames','idToken':tk(CHEN,'陳弟兄'),'wallId':WID,'group':'三排','names':['丙']})
with sync_playwright() as P:
    B=P.chromium.launch()
    # 1. 成員自己加排
    C=Phone(P,B,'陳弟兄','liff',CHEN,'陳弟兄')
    C.go(f'?wall={WID}',2500)
    C.click('#add-group'); C.fill('#new-group-name','四排'); C.click('#new-group-ok'); C.fill('#names','丁'); C.click('#submit',2000)
    g=json.loads([x for x in dump()['代禱牆'] if x[0]==WID][0][5])
    if '四排' in g and [x for x in dump()['代禱名單'] if x[4]=='丁' and x[3]=='四排']: ok('陳弟兄','成員自己新增排並填名字')
    else: issue('陳弟兄','新增排失敗', g)
    C.check_errors('新增排')
    # 2. 建立者改排名：一排→第一排，名字要跟著
    A=Phone(P,B,'王小明','liff',WANG,'王小明')
    A.go(f'?manage={WID}',2500); A.click('#d-edit')
    A.fill('[data-g="0"]','第一排'); A.pg.dispatch_event('[data-g="0"]','input')
    # 3. 刪掉有名字的三排（要二次確認）
    A.click('[data-gdel="2"]',300); A.click('[data-gdel="2"]',300)
    A.click('#save',2000)
    d=dump(); g=json.loads([x for x in d['代禱牆'] if x[0]==WID][0][5])
    rows=[(x[4],x[3]) for x in d['代禱名單'] if x[2]==WID]
    if '第一排' in g and ('甲','第一排') in rows: ok('王小明','改排名後名字跟著到新排名')
    else: issue('王小明','改排名後名字沒跟著', (g, rows))
    if '三排' not in g:
        orphan=[r for r in rows if r[1]=='三排']
        if orphan: issue('王小明','刪掉的排，名字還留在試算表（看不到但佔數量？）', orphan)
        else: ok('王小明','刪排時排裏的名字一起刪除')
    view=gas({'action':'wall','idToken':tk(WANG,'王小明'),'wallId':WID})['wall']
    shown=sum(len(x['names']) for x in view['list'])
    if shown==view['total']: ok('王小明',f'牆上總數 {view["total"]} 跟顯示的名字一致')
    else: issue('王小明','牆上總數跟顯示的名字不一致', (view['total'], shown))
    A.check_errors('改排')
    # 4. 兩支手機同一個人：舊畫面存檔會不會蓋掉另一支手機剛加的名字
    P1=Phone(P,B,'王小明(手機1)','liff',WANG,'王小明'); P2=Phone(P,B,'王小明(手機2)','liff',WANG,'王小明')
    P1.go('?tab=card',2500); P2.go('?tab=card',2500)
    P1.click('[data-day="1"]'); P1.click('#card-edit'); P1.pg.query_selector_all('[data-ci]')[0].fill('手機一加的'); P1.click('#edit-save',1500)
    P2.click('[data-day="3"]'); P2.click('#card-edit'); P2.pg.query_selector_all('[data-ci]')[0].fill('手機二加的'); P2.click('#edit-save',1500)
    c=json.loads([x for x in dump()['代禱卡'] if x[0]==WANG][0][2])['days']
    if '手機一加的' in c[1]['names'] and '手機二加的' in c[3]['names']: ok('王小明','兩支手機各改不同天，兩邊都保留')
    else: issue('王小明','兩支手機同時用：後存的蓋掉先存的', [c[1]['names'], c[3]['names']])
    # 5. 從代禱牆加到代禱卡後，回代禱卡要看得到
    P2.go(f'?wall={WID}',2500); P2.click('[data-pick="二排"]'); P2.fill('#names','牆上來的'); P2.click('#submit',2000)
    P2.go('?tab=card',1500)
    cd=P2.ev("+(localStorage.getItem('pw.cardday')||2)"); P2.click(f'[data-day="{cd}"]',600)
    if '牆上來的' in P2.text('#panel'): ok('王小明','從牆勾加到代禱卡，回代禱卡馬上看得到')
    else: issue('王小明','從牆加到代禱卡，回代禱卡看不到（要重新整理）')
    P1.go('?tab=card',2500); P1.click(f'[data-day="{cd}"]',600)
    if '牆上來的' in P1.text('#panel'): ok('王小明(手機1)','另一支手機重開後也看得到')
    else: issue('王小明(手機1)','另一支手機看不到新加的名字')
    for p in (A,C,P1,P2): p.check_errors('多裝置'); p.close()
    B.close()
print('ISSUES', len(ISSUES))
