from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch()
    page=b.new_page(locale='en-US', viewport={'width':390,'height':850})
    page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
    page.locator('[data-tab=new]').click()
    page.locator('#send').click()
    assert page.get_by_text('Enter a prayer wall name.', exact=True).is_visible()
    b.close()
