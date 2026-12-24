import base64,os,pathlib,json,subprocess,sys
R=pathlib.Path(__file__).resolve().parent; N=R/'node_modules'
if not N.exists(): N=pathlib.Path('/home/claude/tools/node_modules')
if not N.exists(): sys.exit('Run: npm install')
def face(fam,pkg,file,rng,weights='100 900',style='normal'):
    d=base64.b64encode((R/'assets/fonts'/file).read_bytes()).decode()
    return f"@font-face{{font-family:'{fam}';font-style:{style};font-weight:{weights};font-display:swap;src:url(data:font/woff2;base64,{d}) format('woff2');unicode-range:{rng}}}\n"
LAT='U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212'
fonts=face('PJost','jost','jost-latin-wght-normal.woff2',LAT)+face('PJost','jost','jost-latin-ext-wght-normal.woff2','U+0100-02BA,U+1E00-1E9F,U+20A0-20C0')+face('PNews','newsreader','newsreader-latin-wght-normal.woff2',LAT,'200 800')+face('PNews','newsreader','newsreader-latin-wght-italic.woff2',LAT,'200 800','italic')
js=subprocess.run([str(N/'.bin/esbuild'),str(R/'src/main.js'),'--bundle','--minify','--format=iife','--legal-comments=inline','--log-level=warning'],capture_output=True,text=True,env={**os.environ,'NODE_PATH':str(N)})
if js.returncode: sys.exit(js.stderr)
uri=lambda p,m: f'data:{m};base64,'+base64.b64encode(p.read_bytes()).decode()
posters={p.stem:uri(p,'image/jpeg') for p in sorted((R/'assets/posters').glob('*.jpg'))}
assets=json.dumps({'posters':posters})
page=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Professor UVC Toothbrush Sanitizer</title>
<meta name="description" content="A wall-mounted UVC toothbrush sanitizer and sterilizer holder for five brushes, from Professor.">
<meta name="theme-color" content="#06080B">
<style>
{fonts}</style>
<style>
{(R/'src/style.css').read_text()}</style>
<noscript><style>.hud,#gl,.tag,.ringkey{{display:none}}.hc h1 i{{transform:none}}.hero .fade{{opacity:1}}</style></noscript>
</head>
<body>
{(R/'src/body.html').read_text()}
<script>window.__ASSETS={assets}</script>
<!-- three.js (MIT, (c) three.js authors) and Lenis (MIT, (c) darkroom.engineering) are bundled below -->
<script>
{js.stdout.replace('</script','<\\/script')}</script>
</body>
</html>
'''
out=R/'Professor-3D.html'; out.write_text(page); print(out.stat().st_size//1024,'KB')
