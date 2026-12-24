import asyncio,os,pathlib
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent; S=R/'shots'
ARGS=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
U=(R/'Professor-3D.html').as_uri()+'?shot'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME'),args=ARGS); errs=[]
        # 1 panel cross-fade
        pg=await b.new_page(viewport={'width':1280,'height':800}); pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(U+'#about'); await pg.wait_for_timeout(2500)
        await pg.click('.panel__nav a[data-p="proof"]'); await pg.wait_for_timeout(120); await pg.screenshot(path=S/'x_fade1.png')
        await pg.wait_for_timeout(1500); await pg.screenshot(path=S/'x_fade2.png')
        print('section',await pg.evaluate("[...document.querySelectorAll('[data-route]')].find(s=>!s.hidden).dataset.route"), await pg.evaluate("document.querySelector('.panel__nav a[aria-current]').dataset.p"))
        await pg.close()
        # 2 cursor + cart
        pg=await b.new_page(viewport={'width':1280,'height':800}); pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(U); await pg.wait_for_timeout(3000)
        await pg.mouse.move(300,200); await pg.mouse.move(520,330,steps=8); await pg.wait_for_timeout(900)
        print('cursor',await pg.evaluate("document.getElementById('cursor').className"), await pg.evaluate("getComputedStyle(document.getElementById('cursor')).display"))
        await pg.screenshot(path=S/'x_cursor.png')
        await pg.click('.hc [data-buy]'); await pg.wait_for_timeout(1200)
        box=await pg.locator('.line__vis').bounding_box(); print('vis',box)
        await pg.mouse.move(box['x']+box['width']*.8,box['y']+box['height']*.25,steps=6); await pg.wait_for_timeout(600)
        await pg.screenshot(path=S/'x_cart.png'); await pg.close()
        # 3 footer + specs
        pg=await b.new_page(viewport={'width':1280,'height':800}); pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(U); await pg.wait_for_timeout(2500)
        await pg.evaluate("scrollTo(0,document.getElementById('light').offsetTop+document.getElementById('light').offsetHeight-innerHeight*.4)"); await pg.wait_for_timeout(2600)
        await pg.screenshot(path=S/'x_specs.png')
        await pg.evaluate("scrollTo(0,document.body.scrollHeight)"); await pg.wait_for_timeout(1800); await pg.screenshot(path=S/'x_footer.png')
        print('errors',errs); await b.close()
asyncio.run(main())
