from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch()
 for path,excluded in [('?demo&notour','.lang-btn, .day .ct, .mk, .verse, .card-verse'),('?demo&notour&tab=new','.lang-btn, .lc, .presets, textarea, input'),('?demo&notour&tab=walls','.lang-btn, .wall-item'),('?demo=wall&notour','.lang-btn, .label, .intro, .group-pick, .day-pick, .wall-group, .verse'),('?demo=invite&notour','.lang-btn, .label, .intro, .verse, .invite p')]:
  page=b.new_page(locale='en-US',viewport={'width':390,'height':850});page.goto('http://127.0.0.1:18767/'+path,wait_until='domcontentloaded');page.wait_for_timeout(500)
  remaining=page.evaluate('''(excluded) => { const root=document.body.cloneNode(true); root.querySelectorAll(excluded).forEach(e => e.remove()); return [...root.querySelectorAll('*')].filter(e => e.children.length === 0 && !['SCRIPT','STYLE'].includes(e.tagName) && /[\\u3400-\\u9fff]/.test(e.textContent)).map(e=>e.tagName+'.'+e.className); }''',excluded)
  assert not remaining, (path,remaining)
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.close()
 b.close()
