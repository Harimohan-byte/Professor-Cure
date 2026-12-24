"""Screenshot the built page for review.  python3 -I shoot.py [views] [d|m|dm]
views: hero,c1,c2,c3,c4,x1,x2,proof,buy,intro   -> shots/sheet-*.png , shots/intro.png
Set CHROME=/path/to/chrome if Playwright's own Chromium is not installed."""
import asyncio,base64,io,os,pathlib,sys
from playwright.async_api import async_playwright
from PIL import Image
R=pathlib.Path(__file__).resolve().parent; S=R/'shots'; URL=(R/'Professor-3D.html').as_uri()+'?shot'
ARGS=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
VIEWS={'hero':None,'c1':('cycle',.14),'c2':('cycle',.4),'c3':('cycle',.72),'c4':('cycle',.99),'x1':('explode',.3),'x2':('explode',.9),'proof':('light',0),'buy':('buy',0)}
def sheet(ims,w,cols,out):
    ims=[i.resize((w,int(i.height*w/i.width))) for i in ims]; h=ims[0].height; rows=(len(ims)+cols-1)//cols
    s=Image.new('RGB',(cols*w+(cols-1)*6,rows*h+(rows-1)*6),(255,0,255))
    for k,i in enumerate(ims): s.paste(i,((k%cols)*(w+6),(k//cols)*(h+6)))
    s.save(S/out)
async def main(which,sizes):
    S.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.environ.get('CHROME'),args=ARGS)
        for name,w,h in [('d',1280,800),('m',390,844)]:
            if name not in sizes: continue
            pg=await b.new_page(viewport={'width':w,'height':h}); errs=[]; shots=[]
            pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(3500)
            if 'intro' in which:
                fr=[await pg.evaluate(f"__pro.introAt({t})") for t in (.9,1.9,2.75,3.6,4.5,5.6)]
                sheet([Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB') for u in fr],560,2,f'intro-{name}.png')
                await pg.reload(); await pg.wait_for_timeout(3500)
            for k in [k for k in which if k in VIEWS]:
                v=VIEWS[k]
                if v: await pg.evaluate(f"(()=>{{const e=document.getElementById('{v[0]}');scrollTo(0,e.offsetTop+Math.max(0,e.offsetHeight-innerHeight)*{v[1]})}})()")
                else: await pg.evaluate('scrollTo(0,0)')
                await pg.wait_for_timeout(2200); await pg.screenshot(path=S/f'{name}-{k}.png'); shots.append(Image.open(S/f'{name}-{k}.png').convert('RGB'))
            if shots: sheet(shots,640 if name=='d' else 260,2 if name=='d' else 4,f'sheet-{name}.png')
            print(name,'errors:',errs[:5])
        await b.close()
asyncio.run(main((sys.argv[1] if len(sys.argv)>1 else 'hero,c3,x2,buy').split(','), sys.argv[2] if len(sys.argv)>2 else 'd'))
