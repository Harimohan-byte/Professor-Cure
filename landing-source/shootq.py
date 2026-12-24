import asyncio,os,pathlib
from playwright.async_api import async_playwright
from PIL import Image,ImageChops
R=pathlib.Path(__file__).resolve().parent; S=R/'shots'
ARGS=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME'),args=ARGS)
        for q in (0,1):
            pg=await b.new_page(viewport={'width':1280,'height':800})
            await pg.goto((R/'Professor-3D.html').as_uri()+f'?shot&q={q}'); await pg.wait_for_timeout(3500)
            print(q, await pg.evaluate("1"))
            await pg.screenshot(path=S/f'q{q}.png'); await pg.close()
        a=Image.open(S/'q0.png').convert('RGB'); c=Image.open(S/'q1.png').convert('RGB')
        d=ImageChops.difference(a,c); print('diff mean',sum(d.convert('L').getdata())/ (d.width*d.height))
        box=(40,420,440,700); W=Image.new('RGB',(800,280)); W.paste(a.crop(box),(0,0)); W.paste(c.crop(box),(400,0)); W=W.resize((1600,560)); W.save(S/'q_cmp.png')
        await b.close()
asyncio.run(main())
