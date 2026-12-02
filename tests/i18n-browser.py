"""Run against a local server on port 18767; demo data remains untouched."""
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width in (1280, 390):
        page = browser.new_page(viewport={'width': width, 'height': 850}, locale='en-US')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
        page.locator('[data-tab=card]').wait_for()
        assert page.locator('html').get_attribute('lang') == 'en'
        page.locator('[data-lang-toggle]').click()
        assert page.locator('html').get_attribute('lang') == 'zh-Hant'
        page.reload(wait_until='domcontentloaded')
        page.locator('[data-tab=card]').wait_for()
        assert page.locator('html').get_attribute('lang') == 'zh-Hant'
        page.locator('[data-lang-toggle]').click()
        assert page.locator('html').get_attribute('lang') == 'en'
        for tab in ('card', 'walls', 'new'):
            page.locator(f'[data-tab={tab}]').click()
            assert not page.evaluate('document.documentElement.scrollWidth > innerWidth')
        assert not errors, errors
        page.close()
    browser.close()
