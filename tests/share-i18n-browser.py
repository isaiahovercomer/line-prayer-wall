from playwright.sync_api import sync_playwright
import json, re
with sync_playwright() as p:
 b=p.chromium.launch(); page=b.new_page(locale='en-US',viewport={'width':390,'height':850})
 page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
 card=page.evaluate('''() => buildWallFlex({id:'1',title:'Prayer',tag:'',verse:'',theme:'pom',total:1,filled:1,unfilled:1,open:true,list:[{name:'A',names:[{name:'Grace'}]},{name:'B',names:[]}]})''')
 assert not re.search(r'[\u3400-\u9fff]',json.dumps(card,ensure_ascii=False)), 'English LINE card contains untranslated text'
 for button in card['contents']['footer']['contents'][:1]: assert len(button['action']['label'])<=20
 b.close()
