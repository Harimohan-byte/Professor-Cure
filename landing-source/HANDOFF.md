# Handoff, iteration 5 (Claude)

Changed: src/scene.js, src/main.js, src/style.css, src/body.html, build.py, assets/fonts/newsreader-latin-wght-italic.woff2 (new).

1. Depth of field: BokehPass after RenderPass. Camera near/far are now set per frame from distance (near = dist-7, far = dist*3+20). Do not widen them: the depth map is half-float packed and a 0.1-200 range turns the blur to noise.
2. Contact shadow: shader plane `contact` at z .02 under the spill plane, faded by (1 - explode).
3. Window reflection: four bright panes with mullions added to envScene (PMREM).
4. Weighted camera: framing keys (CAM in main.js) run through a damped spring (w=9, zeta=.8). Other state values keep the old exponential blend. Brush pick pushes the camera in (push, pushIdx).
5. Custom cursor: REMOVED (it lagged). The normal cursor stays. Do not bring it back.
6. Adaptive quality: scene.setQuality / lowerQuality / level. Tier 0 full, 1 no DoF, 2 also no refraction and lower res. Phones and weak CPUs start at 1. Test with ?q=0|1|2.
7. Panel: section cross-fade (swapSection) and a panel nav that stays in place.
8. Type: Newsreader italic embedded (real italic, not faux) for <em> key words; data-em on the word-split heading; data-tick counters in the specs.
9. Footer wordmark lights as it scrolls in when the pointer is idle (1.8s); cart thumbnail tilts with a glare.

## Smoothness pass (iteration 5)
- Start-up: main.js calls scene.warm() (renders six states so every shader, texture and render target exists) and scene.bench() (times 4 frames to the end of GPU work, gl.finish) before the intro, then drops to quality tier 1 or 2 if the frame is slower than 22 / 30 ms. Skipped in ?shot mode. No first-appearance shader hitches, no mid-intro resolution pop.
- Runtime fallback is tighter: average frame over 60 frames above 24 ms drops one tier.
- Tier 1 and 2 use 2x MSAA instead of 4x. Pixel ratio cap is 1.35 desktop / 1.25 phone.
- The per-frame DOM block reads all layout first, then writes; setVar() skips unchanged CSS variables (no style recalculation when nothing changed).
- Mouse picking is resolved once per frame (pickAt), not once per pointer event.
- Easing is frame-rate independent everywhere (brush lift and tilt in scene.js, pointer parallax in main.js), so 60, 120 and 144 Hz screens match.
- Removed backdrop-filter blur from the buy card and callouts (it re-blurred the live canvas every frame); nav blur is 12px. Moving overlays have will-change: transform.
