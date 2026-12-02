from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale='en-US', viewport={'width': 390, 'height': 850})
    page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
    page.locator('[data-tab=new]').click()
    assert page.locator('#w-title').get_attribute('placeholder') == 'For example: Community gospel prayer wall'
    assert page.locator('#f-groups h2').inner_text().startswith('Small groups')
    assert page.locator('#w-title').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[data-lang-toggle]').click()
    assert page.locator('#w-title').get_attribute('placeholder') == '例如：小區福音代禱牆'
    assert page.locator('[data-tab=new]').inner_text().strip() == '＋ 建立'
    assert page.locator('#send').inner_text().strip() == '建立並傳到 LINE 群組'
    browser.close()
