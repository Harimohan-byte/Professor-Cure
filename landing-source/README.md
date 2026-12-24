# Professor UVC sanitizer - 3D intro site
    npm install
    python3 build.py          # -> Professor-3D.html (single self-contained file)
    pip install playwright pillow && python3 -m playwright install chromium
    python3 -I shoot.py hero,c1,c3,x2,buy,intro d     # review sheets in shots/   (use m for phone)

    src/scene.js   three.js model, materials, shaders, intro effects, post-processing
    src/main.js    CONFIG, scroll choreography (states), UI, cart, panels
    src/style.css  src/body.html
    assets/        fonts, poster stills (python3 -I posters.py, then build again)
    reference/original-intro.html   the client's starting page
