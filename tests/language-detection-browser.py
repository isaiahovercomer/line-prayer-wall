from pathlib import Path
from playwright.sync_api import sync_playwright

shots = Path('/workspace/ui-polish-2026-12/shots/prayer')
shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for locale, expected in [('zh-TW', 'zh-Hant'), ('en-US', 'en'), ('ja-JP', 'en')]:
        context = browser.new_context(locale=locale, viewport={'width':390, 'height':844})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        for path in ('/?demo&notour', '/move.html'):
            page.goto('http://127.0.0.1:18767' + path, wait_until='domcontentloaded')
            toggle = page.locator('[data-lang-toggle]')
            toggle.wait_for()
            if path.startswith('/?'):
                page.locator('[data-tab=card]').wait_for()
            assert page.locator('html').get_attribute('lang') == expected, (locale, path)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (locale, path)
            box = toggle.bounding_box()
            assert box['width'] >= 44 and box['height'] >= 44
            assert page.evaluate('''el => { const r=el.getBoundingClientRect(); return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2) === el; }''', toggle.element_handle())
            page.screenshot(path=str(shots / f'lang-{locale}-{ "move" if "move" in path else "home"}.png'), full_page=True)
        page.locator('[data-lang-toggle]').click()
        chosen = 'en' if expected == 'zh-Hant' else 'zh-Hant'
        assert page.locator('html').get_attribute('lang') == chosen
        page.reload(wait_until='domcontentloaded')
        assert page.locator('html').get_attribute('lang') == chosen
        page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
        assert page.locator('html').get_attribute('lang') == chosen
        assert not errors, errors
        context.close()
    browser.close()
print('locale detection, persistence, mobile layout: OK')
