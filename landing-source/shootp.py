import asyncio,os,pathlib,sys
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent; S=R/'shots'; S.mkdir(exist_ok=True)
ARGS=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
base=(R/'Professor-3D.html').as_uri()+'?shot'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME'),args=ARGS)
        errs=[]
        for name,vp in (('d',(1280,800)),('m',(390,844))):
            for r in sys.argv[1].split(','):
                pg=await b.new_page(viewport={'width':vp[0],'height':vp[1]}); pg.on('pageerror',lambda e:errs.append(str(e)))
                if r=='light':
                    await pg.goto(base); await pg.wait_for_timeout(2500)
                    await pg.evaluate("scrollTo(0,document.getElementById('light').offsetTop-innerHeight*.15)")
                else:
                    await pg.goto(base+'#'+r); await pg.wait_for_timeout(2500)
                await pg.wait_for_timeout(1800); await pg.screenshot(path=S/f'p-{name}-{r}.png'); await pg.close()
        print('errors',errs[:5]); await b.close()
asyncio.run(main())
