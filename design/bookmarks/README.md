# Pictures of the bookmarks

The bookmarks are rendered by the path tracer in `../decoration-renderer`, so they lie in the same light as the decorations. Read its README first, it needs the same programs.

- `./make.sh koi` renders a bookmark (about 25 seconds) and writes `koi.webp` to `frontend/src/assets/bookmarks`. Without a name, it makes all of them.
  `PASSES=60 ./make.sh koi` is enough for a quick look. The large picture is `../decoration-renderer/out/bookmark-koi.png`.
- `scenes/<name>.js` draws a bookmark. It is 60 wide and 260 high, and only the first 75 stick out of a book, so that part has to say which one it is, even when it is
  only 14 pixels wide. In the window "Your bookmark", the number of the page covers the middle from about 81 to 103.
- `scenes/plates.js` has the plates of enamel on which that number is, in five colors. `./make.sh plates` cuts them apart and writes them to the folder `plates`
  next to the bookmarks. `frontend/src/bookmarks.ts` says which bookmark has which one, and `pagePlate.css` is the look of the number.
- `kit.js` has the `Sheet`, on which a bookmark grows layer by layer: `lay` (something drawn with paths), `stamp` (a small thing at a place, such as a petal), `ribbon`
  (something long that bends, such as a dragon). Each one says its height, color, metal, roughness and shine. With `watch` and `cut`, the outline is made of what was
  stamped, such as the tips of feathers.
- `parts.js` has feathers and scales, which several bookmarks use.
- `scenes/<name>.glsl` can change the fine grain of the surface, such as leather. `look.json` is the light and the view, `look.glsl` and `slab.glsl` make something solid of the maps.
