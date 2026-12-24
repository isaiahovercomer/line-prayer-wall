from playwright.sync_api import sync_playwright
import re
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale='en-US', viewport={'width': 390, 'height': 850})
    page.goto('http://127.0.0.1:18767/?demo&notour', wait_until='domcontentloaded')
    page.locator("[data-tab=card]").wait_for()
    page.evaluate("JOINED=[]; WALLS=[]; go({view:'towall'})")
    assert page.locator('.card h2').inner_text() == 'No prayer walls available'
    assert not re.search(r'[\u3400-\u9fff]', page.locator('.solo, .card, .subbar').all_inner_texts().__str__())
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    browser.close()
