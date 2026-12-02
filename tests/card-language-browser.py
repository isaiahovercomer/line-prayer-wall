from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale='en-US', viewport={'width': 390, 'height': 850})
    page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
    page.locator('#card-edit').click()
    page.locator('[data-ci="0"]').fill('Grace')
    page.locator('[data-lang-toggle]').click()
    assert page.locator('#edit-save').inner_text() == '儲存並更新'
    assert page.locator('[data-ci="0"]').input_value() == 'Grace'
    page.locator('[data-lang-toggle]').click()
    assert page.locator('#edit-save').inner_text() == 'Save changes'
    assert page.locator('[data-ci="0"]').input_value() == 'Grace'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#edit-cancel').click()
    page.locator('#card-paste').click()
    page.locator('#paste-in').fill('Grace')
    page.locator('[data-lang-toggle]').click()
    assert page.locator('#paste-in').input_value() == 'Grace'
    assert page.locator('#paste-parse').inner_text() == '整理成名字'
    assert page.locator('[data-tab=card]').inner_text().strip() == '我的代禱卡'
    browser.close()
