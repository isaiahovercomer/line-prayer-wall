#!/usr/bin/env python3
"""Name cells stay on one horizontal line; seed/wall in corners; envelope at least 44px."""
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:18767/'
SHOT = Path('/workspace/ui-polish-2026-12/shots/praywall-namecell.png')
SHOT.parent.mkdir(parents=True, exist_ok=True)

def setup(page):
    page.goto(BASE + '?demo&notour', wait_until='domcontentloaded')
    page.locator('nav.days').wait_for()
    page.evaluate("""() => {
      CARD.days[0].names = ['許翰中', '媽媽', '這是一個非常長的名字用來測試省略'];
      ON_WALL['許翰中'] = ['小區福音代禱牆'];
      MARKS[0] = ['媽媽'];
      CARD_SEL = 0;
      CARD_MODE = 'view';
      renderCard();
    }""")
    page.locator('.cell .nm').first.wait_for()

def check(page, tag):
    cells = page.locator('.grid .cell').filter(has=page.locator('.nm'))
    assert cells.count() >= 3, tag
    for i in range(cells.count()):
        cell = cells.nth(i)
        nm = cell.locator('.nm')
        rects = nm.evaluate('e => e.getClientRects().length')
        assert rects == 1, (tag, nm.inner_text(), rects)
        # no vertical stacking of CJK (cell not much taller than one line + chrome)
        box = nm.bounding_box()
        assert box and box['height'] < 32, (tag, nm.inner_text(), box)
    # two equal columns; a nowrap name must not stretch a track
    colw = page.evaluate("""() => {
      const g = document.querySelector('.grid');
      const a = g.children[0].getBoundingClientRect();
      const b = g.children[1].getBoundingClientRect();
      const long = [...g.querySelectorAll('.nm')].find(e => e.textContent.length > 10);
      return {
        aw: a.width, bw: b.width, vw: window.innerWidth,
        ar: a.right, br: b.right,
        ellipsis: long ? long.scrollWidth > long.clientWidth + 1 : False
      };
    }""".replace('False','false'))
    assert abs(colw['aw'] - colw['bw']) < 8, (tag, 'unequal columns', colw)
    assert colw['br'] <= colw['vw'] + 1, (tag, 'right column clipped', colw)
    assert colw['ellipsis'], (tag, 'long name did not ellipsis', colw)
    # envelope size
    lt = page.locator('.grid .cell .lt').first
    lb = lt.bounding_box()
    assert lb and lb['width'] >= 44 and lb['height'] >= 44, (tag, lb)
    # seed in top-left of first cell, wall badge top-right of 許翰中
    geo = page.evaluate("""() => {
      const cell = [...document.querySelectorAll('.grid .cell')].find(c => c.querySelector('.nm')?.textContent === '許翰中');
      const cr = cell.getBoundingClientRect();
      const cs = getComputedStyle(cell, '::before');
      const nm = cell.querySelector('.nm').getBoundingClientRect();
      const wb = cell.querySelector('.wb').getBoundingClientRect();
      const lt = cell.querySelector('.lt').getBoundingClientRect();
      return {
        cell: {l:cr.left, t:cr.top, r:cr.right, b:cr.bottom, w:cr.width, h:cr.height},
        name: {l:nm.left, t:nm.top, r:nm.right, b:nm.bottom},
        wall: {l:wb.left, t:wb.top, r:wb.right, b:wb.bottom},
        env: {l:lt.left, t:lt.top, r:lt.right, b:lt.bottom, w:lt.width, h:lt.height},
        seedLeft: cs.left, seedTop: cs.top
      };
    }""")
    c, w, e, n = geo['cell'], geo['wall'], geo['env'], geo['name']
    assert w['t'] - c['t'] < 16, (tag, 'wall not top', geo)
    assert c['r'] - w['r'] < 16, (tag, 'wall not right', geo)
    assert c['b'] - e['b'] < 8 and c['r'] - e['r'] < 8, (tag, 'env not bottom-right', geo)
    # name is roughly centered in remaining space, not a vertical column
    assert n['r'] - n['l'] >= 36, (tag, 'name too narrow, maybe vertical', geo)
    # clicking name still toggles prayed
    pressed = page.locator('.mk', has_text='許翰中').get_attribute('aria-pressed')
    page.locator('.mk', has_text='許翰中').click()
    after = page.locator('.mk', has_text='許翰中').get_attribute('aria-pressed')
    assert after != pressed, tag
    # restore
    page.locator('.mk', has_text='許翰中').click()

with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (390, 360):
        for locale, lang in (('zh-TW', 'zh'), ('en-US', 'en')):
            for mode in ('light', 'dark'):
                page = browser.new_page(locale=locale, viewport={'width': width, 'height': 850})
                page.add_init_script(f"localStorage.setItem('lang', '{lang}'); localStorage.setItem('pw.mode', '{mode}');")
                setup(page)
                check(page, f'{width}-{lang}-{mode}')
                if width == 390 and lang == 'zh' and mode == 'light':
                    page.locator('.grid').screenshot(path=str(SHOT))
                page.close()
    browser.close()
print('ok', SHOT, 'bytes', SHOT.stat().st_size)
