# Pictures of decorations

A small path tracer (WebGL 2, in a hidden Chrome of its own) for objects that are described by distance functions in GLSL.
It gives real soft light, shadows and bounced light, and matches plant.webp and cactus.webp. It made the candle, the hourglass, the table clock, the lava lamp, the globe, the gramophone and
the terrarium of the shop.

It needs Node.js, Google Chrome (`google-chrome`) with a graphics card, and the image `shelved-dev`, which `make setup` in the main folder builds.
Run everything in this folder. The pictures go to `out/`, which is not part of the repository.

## Make a picture
1. `scenes/<name>.json`: size of the picture, `pixelsPerUnit`, `target` (the middle of the view), `box` (nothing of the object may be
   outside), light (`keyPower`, `dome`, `exposure`). Keep `elevation` 9 and the light values, so everything looks like one set.
   Something with straight sides, such as the terrarium, needs `"slant": [0.123, 0.158]` instead of the elevation: then everything runs to the left and up on its
   way to the back, at the same angle as the shelf (`shelfDepth` in frontend/src/shelf.ts).
2. `scenes/<name>.glsl` (one unit = 100 shelf pixels, y is up, z is towards the viewer, the object stands on y = 0):
   - `vec2 scene(vec3 p)`: distance to the closest part, and the number of the part. Scale the distance by 0.6 to 0.8 if there is a lot of noise in it.
   - `float detail(vec3 p)`: the same distance (without the scale) minus fine relief. Only used for the normals.
   - `void surface(vec3 p, vec3 n, inout Surface s)`: linear color, roughness, metal, emission.
   - `vec3 glow(vec3 ro, vec3 rd, float far)`: light along a ray that is not solid (flames). `return vec3(0);` without any.
   - optional `#define LAMPS n` and `void lamp(int i, out vec4 placeAndRadius, out vec3 power)`: light from the object itself, without noise.
     Don't put a lamp into something solid, it would be in its own shadow.
   - `uPhase` goes from 0 to 1 over a loop. `noise8` repeats every 8 units, for seamless loops.
   Helpers: noise, fbm, hash, roundBox, capsule, smin, smax, turn, closer.
3. `node render.mjs <scene> passes=100 scale=1 name=test` for a quick look, `passes=600 scale=2` at the end (about a minute). Out: `out/`.
   Some viewers show the transparent part black.
4. `./board.sh out/test.png:<width>:<height> ...` puts it next to the plant and the cactus: `out/board.png`.
5. `./pack.sh <picture> <name> <width> <height>` takes `out/<picture>.png`, cuts it to the object, scales it to three times the shelf pixels and writes the webp.
   It prints the shape (width / height). Use sizes with that shape in shared/decorations.ts.

## Moving parts
`node render.mjs candle passes=300 scale=2 name=flame part=0.233,0.49,0.445,0.51 frames=30 loop=30` renders only a part (x, y, width, height
in shares, from the bottom left). With a whole picture that was rendered with `name=still-candle`, `./pack.sh still-candle candle 57 81 flame 0.233,0.49,0.445,0.51 80` lays it with soft edges over the still
picture (the order: still, name, size, frames, part, ms, quality). That gives an animated webp and `<name>-still.webp`. `./sheet.sh flame 6` shows all frames on one picture.
In the app, DecorationPicture.vue has the list `stills`: with prefers-reduced-motion, the browser shows the still picture.

The wax of the lava lamp is made in the same way:
- `render.mjs lavalamp passes=300 scale=2 name=lava part=0.157,0.302,0.686,0.547 frames=60 loop=60`, `pack.sh still-lavalamp lavalamp 45 137 lava 0.157,0.302,0.686,0.547 130 60`

With `frames=20 firstFrame=20 loop=60`, three processes can share the frames of a loop. All the drops of wax follow each other, so
that the loop is over when each has reached the place of the next one. That needs three times fewer frames.

## Into the app
Copy the webp files from `out/` to `frontend/src/assets`, and add the decoration to `shared/decorations.ts`, `shared/shop.ts`,
`DecorationPicture.vue`, the test of the order in `shop.test.ts` and the README of the app.

## Glass
`#define GLASS` and `float glass(vec3 p)`, the distance to the glass. `march` doesn't know it, so it has no shadow.
- Thin glass (hourglass, clock, terrarium): the light goes straight through, is reflected with the Fresnel share, and edges are a little darker.
  `#define MIRROR 0.7` makes it reflect less than the usual 1.8, so that large flat panes don't look milky (terrarium).
  Reflections and flames with nothing solid behind them are collected on their own (`veil`), and cover as much as they are bright.
- `#define LIQUID 1.33` and `const vec3 LIQUID_DARK` (lava lamp): full of liquid, which bends and colors the light. `glow` can let it shine.
- `#define STRIPS 5.0`: two upright lights at the sides, for long highlights on upright glass and metal. Also works without glass (gramophone, only faintly).

## Map
`scenes/<name>-map.json` has polygons of longitude and latitude. The page draws them to a texture, `uniform sampler2D uMap` (see globe.glsl).

`./quick.sh candle globe ...` renders quick looks at the same time: `out/quick.png`.

## A set of flat things
`node render.mjs koi set=../bookmarks` renders a bookmark. A set has the same `look.json` for all of its scenes, and a script for each one that draws `uRelief` (distance
to the outline, height, metal, roughness) and `uPaint` (color, own light). See `../bookmarks/README.md`.
