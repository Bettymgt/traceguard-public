from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os
project = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage'])
    for width,height in [(1440,1000),(390,844),(320,720)]:
        page=browser.new_page(viewport={'width':width,'height':height})
        errors=[]; requests=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('request',lambda r: requests.append(r.url))
        page.goto((project/'docs/index.html').as_uri())
        page.get_by_role('link',name='Start guided review').click()
        expect(page.locator('#campaign-comparison .campaign-number')).to_have_text(['45/75 → 0/75','24/39 → 39/39'])
        expect(page.locator('#campaign-comparison')).to_contain_text('Separate from the 12 Cloud audits')
        expect(page.locator('#campaign-comparison')).to_contain_text('do not establish production safety')
        expect(page.locator('#decisions .verdict')).to_have_text(['GO','BLOCKED'])
        expect(page.locator('#stage')).to_contain_text('WITHHELD')
        expect(page.locator('#stage')).to_contain_text('actual R1 browser assertion passed')
        expect(page.locator('#prev')).to_be_disabled()
        page.locator('#next').click()
        expect(page.locator('#stage')).to_contain_text('1,663')
        expect(page.locator('.tokens span')).to_have_text(['334','378','505','446'])
        expect(page.locator('#stage')).to_contain_text('warning observed')
        page.locator('#next').click()
        expect(page.locator('#stage')).to_contain_text('GO → BLOCKED')
        page.locator('#next').click()
        expect(page.locator('#decisions .verdict')).to_have_text(['GO','NO_GO'])
        expect(page.locator('#stage')).to_contain_text('€27.49 (expected €27.50)')
        expect(page.locator('#stage')).to_contain_text('PASS · r1-healthy')
        page.locator('#stepbar button').nth(1).click()
        expect(page.locator('#stage')).to_contain_text('Cloud timeline counts and token sum match the CI manifest')
        expect(page.locator('.tokens span')).to_have_text(['334','457','578','545'])
        page.locator('#prev').click()
        expect(page.locator('#stage')).to_contain_text('€27.49')
        page.get_by_role('button',name='Healthy release control').click()
        expect(page.locator('#decisions .verdict')).to_have_text(['GO','GO'])
        expect(page.locator('#stage')).to_contain_text('Condition: None')
        page.locator('#stepbar button').nth(2).click()
        expect(page.locator('#stage')).to_contain_text('gate allows GO')
        expect(page.locator('#verification')).to_contain_text('12/12 root receipts reconciled')
        expect(page.locator('#verification')).to_contain_text('1/2 warning independently observed')
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),f'overflow at {width}px'
        assert not errors,errors
        assert all(r.startswith('file:') for r in requests),requests
        page.get_by_role('button',name='Missing authentication proof').click()
        page.screenshot(path=str(project.parent/f'replay-{width}.png'),full_page=True)
        page.close()
        print(f'PASS: {width}px — all three scenarios, navigation, exact evidence, limits, no network/JS errors or overflow')
    browser.close()
