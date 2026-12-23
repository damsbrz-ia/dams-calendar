import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(**({"executable_path":os.environ["CHROMIUM_PATH"]} if os.getenv("CHROMIUM_PATH") else {}))
    page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8787/")
    page.get_by_text("Calendrier connecté et protégé").wait_for()
    page.locator("#add").click()
    page.locator("#title").fill("Événement test")
    page.locator("#save").click()
    page.get_by_text("Événement test",exact=True).wait_for()
    page.get_by_text("Événement test",exact=True).click()
    page.locator("#title").fill("Événement modifié")
    page.locator("#save").click()
    page.get_by_text("Événement modifié",exact=True).wait_for()
    page.locator("[data-view=month]").click()
    page.get_by_text("Calendrier connecté et protégé").wait_for()
    page.locator("[data-view=day]").click()
    page.get_by_text("Événement modifié",exact=True).wait_for()
    page.locator("#theme").click()
    page.locator("#theme").click()
    page.reload()
    assert page.locator("html").get_attribute("data-theme")=="dark"
    page.get_by_text("Événement modifié",exact=True).click()
    page.once("dialog",lambda d:d.accept())
    page.locator("#remove").click()
    page.get_by_text("Aucun événement pour cette journée.").wait_for()
    assert not errors,errors
    for width in [320,390,800,1024]:
        page.set_viewport_size({"width":width,"height":844})
        assert page.locator("body").evaluate("(el)=>el.scrollWidth<=innerWidth")
    browser.close()
    print("OK formulaire, navigation, persistance, suppression, thème, tailles")
