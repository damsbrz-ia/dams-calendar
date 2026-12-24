"""Private-key login smoke test. Use PREVIEW_LOCAL_AUTH=1 and a private key file outside the repository."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
url=os.getenv('TEST_URL','http://127.0.0.1:8787/')
key=Path(os.environ['TEST_LOGIN_KEY_FILE']).read_text().strip()
with sync_playwright() as pw:
    browser=pw.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.getenv('CHROMIUM_PATH') else {}),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page.goto(url);page.locator('#login-panel').wait_for();assert not page.locator('#import-open').is_enabled()
    page.locator('#login-key').fill('B'*43);page.locator('#login-submit').click();page.get_by_text('Clé d’accès incorrecte.').wait_for()
    page.locator('#login-key').fill(key);page.locator('#login-submit').click();page.get_by_text('Calendrier connecté et protégé').wait_for();assert page.locator('#import-open').is_enabled()
    page.locator('#import-open').click();page.locator('#import-dialog').wait_for();page.locator('#import-name').wait_for();page.locator('#import-close').click();page.reload();page.get_by_text('Calendrier connecté et protégé').wait_for();page.locator('#logout').click();page.locator('#login-panel').wait_for();assert not page.locator('#import-open').is_enabled();browser.close();print('Connexion privée : refus mauvaise clé, accès import, persistance cookie, déconnexion OK')
