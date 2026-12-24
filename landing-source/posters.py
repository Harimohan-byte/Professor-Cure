import asyncio,base64,pathlib,sys
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent
ARGS=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=sys.argv[1] if len(sys.argv)>1 else None,args=ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':800})
        await pg.goto((R/'Professor-3D.html').as_uri()+'?shot'); await pg.wait_for_timeout(3000)
        for name,w,h in [('hero',1440,900),('card',1000,750),('thumb',400,400)]:
            url=await pg.evaluate(f"__pro.still('{name}',{w},{h})")
            (R/'assets/posters'/f'{name}.jpg').write_bytes(base64.b64decode(url.split(',')[1])); print(name)
        await b.close()
asyncio.run(main())
