#!/bin/bash
# make.sh [<bookmark>...]  Renders bookmarks (all of them without a name) and writes them to frontend/src/assets/bookmarks.
# PASSES=60 is enough for a quick look.
cd "$(dirname "$0")" && renderer=../decoration-renderer && assets=$(realpath ../../frontend/src/assets/bookmarks)
[ $# = 0 ] && set -- $(basename -s .js scenes/*.js)
for name in "$@"; do node $renderer/render.mjs "$name" set=. passes=${PASSES:-500} scale=3 name="bookmark-$name" || exit 1; done
docker run --rm --user "$(id -u):$(id -g)" -v "$(realpath $renderer)/out:/w" -v "$assets:/a" shelved-dev node -e "
const s=require('sharp'),fs=require('fs');(async()=>{for(const n of process.argv.slice(1)){const to='/a/'+n+'.webp'
await s('/w/bookmark-'+n+'.png').resize(240,1040,{kernel:'lanczos3'}).webp({quality:86,alphaQuality:95,effort:6,smartSubsample:true}).toFile(to);console.log(n,fs.statSync(to).size)}})()" "$@"
