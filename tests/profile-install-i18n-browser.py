from playwright.sync_api import sync_playwright
import re

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale='en-US', viewport={'width': 390, 'height': 850})
    page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
    page.locator("[data-tab=card]").wait_for()
    page.evaluate('installFlow()')
    assert page.locator('h1').last.inner_text() == 'My Prayer Card · Community Prayer Wall'
    assert not re.search(r'[\u3400-\u9fff]', page.locator('.solo').inner_text())
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[data-lang-toggle]').click()
    assert page.locator('.solo h1').inner_text() == '我的代禱卡．小區代禱牆'
    page.locator('[data-lang-toggle]').click()
    page.evaluate('myDataFlow()')
    page.locator('#del-me').wait_for()
    assert page.locator('.solo h1').inner_text() == 'My personal data'
    browser.close()
