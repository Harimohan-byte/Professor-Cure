import asyncio,os,pathlib
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent; S=R/'shots'
ARGS=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME'),args=ARGS); errs=[]; logs=[]
        pg=await b.new_page(viewport={'width':1280,'height':800}); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:logs.append(m.text) if m.type in('warning','error') else None)
        await pg.goto((R/'Professor-3D.html').as_uri()); await pg.wait_for_timeout(14000)
        print('classes',await pg.evaluate("document.documentElement.className"))
        await pg.screenshot(path=S/'n_a.png')
        await pg.mouse.move(400,300); await pg.mouse.move(380,300,steps=4); await pg.wait_for_timeout(2500)
        print('cursor hidden?',await pg.evaluate("getComputedStyle(document.body).cursor"), 'has-cursor',await pg.evaluate("document.body.classList.contains('has-cursor')"))
        await pg.screenshot(path=S/'n_b.png')
        print('errors',errs,'logs',[l for l in logs if 'Failed to load' not in l][:5]); await b.close()
asyncio.run(main())
