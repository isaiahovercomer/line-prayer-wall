#!/usr/bin/env python3
"""English mode: default week categories and footer verse are English; custom names stay; Chinese mode unchanged."""
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:18767/'
CATS_EN = ['Family', 'Relatives', 'Friends', 'Colleagues/Classmates', 'Neighbors', 'Saints', 'Street contacts']
VERSE_EN = 'Moreover as for me, far be it from me that I would sin against Jehovah by ceasing to pray for you, but I will instruct you in the good and right way.'
REF_EN = '1 Sam. 12:23'

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale='en-US', viewport={'width': 390, 'height': 850})
    page.add_init_script("localStorage.setItem('lang','en')")
    page.goto(BASE + '?demo&notour', wait_until='domcontentloaded')
    page.locator('nav.days').wait_for()
    labels = page.locator('nav.days .ct').all_inner_texts()
    assert labels == CATS_EN, labels
    wd0 = page.locator('nav.days [data-day="0"] .wd')
    box = wd0.bounding_box()
    assert box and box['height'] < 28, box
    text = ' '.join(wd0.inner_text().split())
    assert text in ("Lord’s Day", "Lord's Day"), text
    assert wd0.evaluate('e => e.getClientRects().length') == 1
    # Wednesday title
    page.locator('nav.days [data-day="3"]').click()
    heading = page.locator('.pcard .head h2').inner_text()
    assert 'Wednesday' in heading and 'Colleagues/Classmates' in heading, heading
    assert '同事' not in heading
    verse = page.locator('blockquote.verse').inner_text()
    assert VERSE_EN in verse and REF_EN in verse, verse
    assert '撒母耳' not in verse and '斷不停止' not in verse

    # week tabs are a single nowrap row that can scroll sideways
    for el in page.locator('nav.days .wd, nav.days .ct').all():
        text = el.inner_text().replace('\n', ' ').strip()
        rects = el.evaluate('e => e.getClientRects().length')
        assert rects == 1, (text, rects)
        assert '\n' not in el.inner_text()
    assert "Colleagues/Classmates" in page.locator('nav.days [data-day="3"] .ct').inner_text()
    assert page.locator('nav.days [data-day="0"] .wd').inner_text().replace('\n',' ') in ("Lord’s Day", "Lord's Day")
    assert page.locator('nav.days [data-day="0"] .wd').evaluate('e => e.getClientRects().length') == 1
    days = page.locator('nav.days')
    box = days.evaluate("e => ({cw: e.clientWidth, sw: e.scrollWidth, ch: e.clientHeight})")
    assert box['sw'] >= box['cw']
    # today (or selected) tab is scrolled into the visible strip
    page.evaluate('() => scrollDayTabs()')
    vis = page.evaluate("""() => {
      const nav = document.querySelector('nav.days');
      const pin = nav.querySelector('.day.today') || nav.querySelector('.day.on');
      const nr = nav.getBoundingClientRect(), pr = pin.getBoundingClientRect();
      return pr.left >= nr.left - 8 && pr.right <= nr.right + 8;
    }""")
    assert vis, 'today/selected tab not in view'

    assert page.evaluate("displayCat('家人')") == 'Family'
    assert page.evaluate("displayCat('小組特會')") == '小組特會'
    page.evaluate("() => { CARD.days[3].cat = '小組特會'; CARD_SEL = 3; CARD_MODE = 'view'; renderCard(); }")
    assert page.locator('nav.days [data-day="3"] .ct').inner_text() == '小組特會'
    page.evaluate("() => { CARD.days[3].cat = '同事(學)'; CARD_SEL = 3; CARD_MODE = 'view'; renderCard(); }")
    page.locator('[data-lang-toggle]').click()
    page.locator('nav.days').wait_for()
    zh = page.locator('nav.days .ct').all_inner_texts()
    assert zh == ['家人', '親戚', '好友', '同事(學)', '鄰居', '聖徒', '馬路'], zh
    vzh = page.locator('blockquote.verse').inner_text()
    assert '至於我，斷不停止為你們禱告' in vzh and '撒母耳記上十二章23節' in vzh, vzh
    browser.close()
print('ok')
