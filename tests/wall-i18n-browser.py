from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale='en-US', viewport={'width': 390, 'height': 850})
    page.goto('http://127.0.0.1:18767/?demo=wall&notour', wait_until='domcontentloaded')
    assert page.locator('#fill-h').inner_text() == 'Fill in the prayer list'
    assert page.locator('#names').get_attribute('placeholder').startswith('One name per line')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#names').fill('Grace')
    page.locator('[data-lang-toggle]').click()
    assert page.locator('#fill-h').inner_text() == '填寫代禱名單'
    assert page.locator('#names').input_value() == 'Grace'
    browser.close()
