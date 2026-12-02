from playwright.sync_api import sync_playwright
import re

with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (1280, 390):
        page = browser.new_page(viewport={'width': width, 'height': 850}, locale='en-US')
        page.goto('http://127.0.0.1:18767/move.html', wait_until='domcontentloaded')
        assert page.locator('html').get_attribute('lang') == 'en'
        assert page.locator('[data-lang-toggle]').count() == 1
        page.locator('.faq details').evaluate_all('(els) => els.forEach(e => e.open = true)')
        text = page.locator('body').inner_text()
        assert not re.search(r'[\u3400-\u9fff]', text.replace('中 / EN', '')), text
        assert not page.evaluate('document.documentElement.scrollWidth > innerWidth')
        page.locator('[data-lang-toggle]').click()
        assert page.locator('html').get_attribute('lang') == 'zh-Hant'
        page.reload()
        assert page.locator('html').get_attribute('lang') == 'zh-Hant'
        page.locator('[data-lang-toggle]').click()
        assert page.locator('html').get_attribute('lang') == 'en'
        page.close()
    browser.close()
