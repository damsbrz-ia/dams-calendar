"""Synthetic end-to-end import; run with local preview and Playwright, Pillow, reportlab."""
import os,time,tempfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from reportlab.pdfgen import canvas
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as d:
    p=Path(d);rows=[['Nom','21/12/2026','22/12/2026','23/12/2026'],['NOM TEST','07:00-14:00','Repos','17:00-01:00'],['AUTRE NOM','08:00-15:00','Repos','12:00-20:00']]
    font=ImageFont.truetype(os.getenv('FONT_PATH','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'),35);img=Image.new('RGB',(1400,400),'white');draw=ImageDraw.Draw(img)
    for i,r in enumerate(rows):
        for x,t in zip([25,350,700,1050],r):draw.text((x,40+i*100),t,fill='black',font=font)
    img.save(p/'planning.png')
    pdf=canvas.Canvas(str(p/'planning.pdf'),pagesize=(720,240));pdf.setFont('Helvetica',14)
    for i,r in enumerate(rows):
        for x,t in zip([15,160,340,520],r):pdf.drawString(x,200-i*50,t)
    pdf.save()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.getenv('CHROMIUM_PATH') else {}),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(os.getenv('TEST_URL','http://127.0.0.1:8787/'));page.get_by_text('Calendrier connecté et protégé').wait_for();page.locator('#import-open').click()
        for _ in range(50):
            if page.locator('#import-start').is_enabled():break
            time.sleep(.1)
        for field,value in [('name','NOM TEST'),('anchor','2026-12-21'),('opening','08:00'),('closing','22:00'),('commute','25')]:page.locator('#import-'+field).fill(value)
        requests=[];page.on('request',lambda r:requests.append(r.url))
        for ext,expected in [('pdf','3 journée(s) ajoutée(s)'),('png','3 déjà à jour')]:
            page.locator('#import-file').set_input_files(p/('planning.'+ext));page.locator('#import-start').click()
            for _ in range(100):
                time.sleep(.5)
                if page.locator('#import-start').is_enabled():break
            status=page.locator('#import-status').inner_text();assert expected in status,status;print(ext,status)
        assert all(u.startswith(os.getenv('TEST_URL','http://127.0.0.1:8787/').rstrip('/')) for u in requests if u.startswith('http')),requests
        page.locator('#import-close').click();assert 'Travail · Ouverture' in page.locator('#agenda').inner_text();page.reload();page.get_by_text('Calendrier connecté et protégé').wait_for();page.locator('#import-open').click();page.locator('#import-name').wait_for();
        for _ in range(50):
            if page.locator('#import-start').is_enabled():break
            time.sleep(.1)
        assert page.locator('#import-name').input_value()=='NOM TEST';assert page.locator('#import-commute').input_value()=='25';assert not errors,errors;browser.close();print('PDF, OCR, dédoublonnage, préférences et interface mobile : OK')
