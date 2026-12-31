# Pictures of the bookmarks

The bookmarks are rendered by the path tracer in `../decoration-renderer`, so they lie in the same light as the decorations. Read its README first, it needs the same programs.

- `./make.sh koi` renders a bookmark (about 25 seconds) and writes `koi.webp` to `frontend/src/assets/bookmarks`. Without a name, it makes all of them.
  `PASSES=60 ./make.sh koi` is enough for a quick look. The large picture is `../decoration-renderer/out/bookmark-koi.png`.
- `scenes/<name>.js` draws a bookmark. It is 60 wide and 260 high, and only the first 75 stick out of a book, so that part has to say which one it is, even when it is
  only 14 pixels wide. It also has a calm place for the number of the page, below
  those 75 and about 34 wide and 14 high, which also looks good when it is empty. Nothing is written into the picture: `places` in `frontend/src/bookmarks.ts` says
  where the number is, how large it can be and how it looks, and `pageNumber.css` draws it there. The shelf shows the colors at a height of about 150 to 160 (`BookmarkEdge.vue`).
- `kit.js` has the `Sheet`, on which a bookmark grows layer by layer: `lay` (something drawn with paths), `stamp` (a small thing at a place, such as a petal), `ribbon`
  (something long that bends, such as a dragon). Each one says its height, color, metal, roughness and shine. With `watch` and `cut`, the outline is made of what was
  stamped, such as the tips of feathers.
- `parts.js` has feathers, scales, ovals and rims, which several bookmarks use.
- `scenes/<name>.glsl` can change the fine grain of the surface, such as leather. `look.json` is the light and the view, `look.glsl` and `slab.glsl` make something solid of the maps.
