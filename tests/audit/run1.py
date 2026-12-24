import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from harness import *
reset()
with sync_playwright() as P:
    B=P.chromium.launch()
    # ===== 王小明：第一次在 LINE 打開（LIFF） =====
    A=Phone(P,B,'王小明','liff',U('王小明'),'王小明')
    A.go('')
    t=A.text()
    if '我的代禱卡' in t: ok('王小明','首頁顯示代禱卡')
    else: issue('王小明','首頁沒有代禱卡', t[:120])
    A.check_errors('首頁')
    # 編輯今天的名單
    A.click('#card-edit')
    cells=A.pg.query_selector_all('[data-ci]')
    for i,n in enumerate(['張三','李四','王五','張三']): cells[i].fill(n)
    A.click('#edit-save',1500)
    d=dump(); card=[r for r in d['代禱卡'] if r and r[0]==U('王小明')]
    today=A.ev('new Date().getDay()')
    if card and json.loads(card[0][2])['days'][today]['names']==['張三','李四','王五']: ok('王小明','編輯名單存到後端（重複的名字自動去掉）')
    else: issue('王小明','編輯名單沒存好', card[:1])
    # 打勾已代禱，重新整理後還在
    A.click('[data-mark="李四"]')
    A.go('?tab=card')
    if A.ev("document.querySelector('[data-mark=\"李四\"]').getAttribute('aria-pressed')")=='true': ok('王小明','已代禱打勾重開後保留')
    else: issue('王小明','已代禱打勾沒保留')
    # 貼上名單
    A.click('#card-paste'); A.fill('#paste-in','週一 陳一 陳二\n主日：林三、林四\n馬路 吳五'); A.click('#paste-parse')
    pv=A.text('.paste')
    A.click('#paste-add',1500)
    c=json.loads([r for r in dump()['代禱卡'] if r[0]==U('王小明')][0][2])['days']
    if '陳一' in c[1]['names'] and '林三' in c[0]['names'] and '吳五' in c[6]['names']: ok('王小明','貼上名單依星期分好')
    else: issue('王小明','貼上名單分天錯誤', [d['names'] for d in c])
    # 名單代碼：自己的代碼匯入 → 全部已有
    A.click('#card-code'); code=A.ev('encodeList(CARD)'); A.fill('#code-in',code); A.click('#code-import',1500)
    tt=A.toast()
    if '已' in tt or 'already' in tt.lower(): ok('王小明','匯入自己的代碼顯示「都已經有了」')
    else: issue('王小明','匯入自己代碼的提示不對', tt)
    # 寫信
    A.go('?tab=card'); A.click('[data-letter="張三"]',1200)
    urls=A.ext+[A.pg.url]+(A.ev('(window.__liff||{}).opened||[]') if 'praywall' in A.pg.url else [])
    if any('line-love-letter' in u or 'liff.line.me' in u for u in urls): ok('王小明','按信封開寫信頁', )
    else: issue('王小明','按信封沒有開寫信頁', urls[-3:])
    A.check_errors('代禱卡')
    # ===== 建立代禱牆 =====
    A.go('?tab=new')
    A.fill('#w-title','小區福音代禱牆'); A.pg.dispatch_event('#w-title','input')
    A.click('#g-bulk'); A.fill('#bulk','一排\n二排\n三排'); A.click('#bulk-ok')
    A.click('#send',2500)
    W=[r for r in dump()['代禱牆'] if r and str(r[1])=='小區福音代禱牆']
    shares=A.ev('window.__liff.shares.length')
    if W: ok('王小明','建立代禱牆成功'); WID=W[0][0]
    else: issue('王小明','建立代禱牆失敗', A.toast()); WID=None
    if shares: ok('王小明','建立後跳出分享到群組')
    else: issue('王小明','建立後沒有分享')
    gr=json.loads(W[0][5]) if W else []
    if gr==['一排','二排','三排']: ok('王小明','排的名單正確')
    else: issue('王小明','排名單不對', gr)
    A.check_errors('建立代禱牆')
    open(''+__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/state.json','w').write(json.dumps({'WID':WID}))
    # 編輯代禱牆：改標題、加排
    A.go(f'?manage={WID}',2500)
    if A.has('#d-edit'): A.click('#d-edit')
    else: issue('王小明','?manage 連結沒進管理頁', A.text()[:100])
    A.fill('#w-title','小區福音代禱牆2026'); A.pg.dispatch_event('#w-title','input')
    A.click('#g-add'); A.pg.query_selector_all('[data-g]')[-1].fill('四排'); A.pg.dispatch_event('[data-g="3"]','input')
    A.click('#save',2000)
    W=[r for r in dump()['代禱牆'] if r[0]==WID][0]
    if W[1]=='小區福音代禱牆2026' and '四排' in json.loads(W[5]): ok('王小明','編輯代禱牆（標題、加排）存好')
    else: issue('王小明','編輯代禱牆沒存好', W[1:6])
    # 自己在牆上填名字，並加到代禱卡
    A.go(f'?wall={WID}',2500)
    A.click('[data-pick="二排"]'); A.fill('#names','趙六\n錢七')
    A.click('#submit',2500)
    nm=[r for r in dump()['代禱名單'] if r[2]==WID]
    if len(nm)==2: ok('王小明','在代禱牆填 2 位')
    else: issue('王小明','填名字結果不對', nm)
    c=json.loads([r for r in dump()['代禱卡'] if r[0]==U('王小明')][0][2])['days']
    cd=A.ev("+(localStorage.getItem('pw.cardday')||2)")
    if '趙六' in c[cd]['names']: ok('王小明','勾「也加到代禱卡」→ 加進代禱卡')
    else: issue('王小明','沒加到代禱卡', [x['names'] for x in c])
    sent=A.ev('window.__liff.sent.length')
    if sent: ok('王小明','填完自動貼代禱牆圖卡到聊天室')
    else: issue('王小明','沒有自動貼圖卡（群組內 LIFF）')
    A.check_errors('代禱牆填寫')
    # 回代禱卡：牆上的名字有「牆」標記
    A.go('?tab=card'); A.click(f'[data-day="{cd}"]')
    if A.has('.wb'): ok('王小明','代禱卡上牆的名字有「牆」標記')
    else: issue('王小明','代禱卡沒有「牆」標記')
    # 放上代禱牆：把卡片名字放到牆
    A.go('?tab=card'); A.click(f'[data-day="{today}"]'); A.click('#card-towall')
    opts=A.pg.eval_on_selector_all('[data-wp] b','e=>e.map(x=>x.innerText)')
    if any('小區福音代禱牆2026' in o for o in opts): ok('王小明','放上代禱牆看得到自己建立的牆')
    else: issue('王小明','放上代禱牆看不到自己的牆', opts)
    A.click('[data-pk="張三"]'); A.click(f'[data-wp="{WID}"]'); A.click('[data-gp="一排"]'); A.click('#tw-go',2000)
    nm=[r for r in dump()['代禱名單'] if r[2]==WID and r[4]=='張三']
    if nm: ok('王小明','放上代禱牆成功')
    else: issue('王小明','放上代禱牆失敗', A.toast())
    A.check_errors('放上代禱牆')
    A.close(); B.close()
print('ISSUES', len(ISSUES))
