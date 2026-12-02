from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale='en-US', viewport={'width': 390, 'height': 850})
    page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
    page.locator('[data-tab=admin]').click()
    assert page.locator('.subbar h1').inner_text() == 'Administration'
    assert page.locator('#a-q').get_attribute('placeholder') == 'Search prayer wall name or creator'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#a-q').fill('test')
    page.locator('[data-lang-toggle]').click()
    assert page.locator('.subbar h1').inner_text() == '總管理後台'
    assert page.locator('#a-q').input_value() == 'test'
    browser.close()
