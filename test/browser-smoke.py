import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(**({"executable_path":os.environ["CHROMIUM_PATH"]} if os.getenv("CHROMIUM_PATH") else {}))
    page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8787/")
    page.get_by_text("Connectée · schéma 1").wait_for()
    page.get_by_text("Service worker enregistré").wait_for()
    assert page.locator("body").evaluate("(e)=>e.scrollWidth<=innerWidth")
    page.locator("#theme").click()
    assert page.locator("html").get_attribute("data-theme")=="light"
    page.locator("#theme").click()
    assert page.locator("html").get_attribute("data-theme")=="dark"
    page.reload()
    assert page.locator("html").get_attribute("data-theme")=="dark"
    page.locator("#refresh").click()
    page.get_by_text("Connectée · schéma 1").wait_for()
    assert not errors,errors
    page.screenshot(path=os.getenv("SCREENSHOT_PATH","/tmp/dams-calendar-mobile.png"),full_page=True)
    page.set_viewport_size({"width":320,"height":568})
    assert page.locator("body").evaluate("(e)=>e.scrollWidth<=innerWidth")
    browser.close()
    print("OK : rendu mobile Chromium, aucun débordement à 320/390 px, thème persistant, connexion SQLite, service worker, actualisation.")
