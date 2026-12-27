#!/bin/bash
# quick.sh <scene>...  Renders quick looks at the same time, and shows them all: out/quick.png
cd "$(dirname "$0")" && mkdir -p out
for s in "$@"; do node render.mjs $s passes=${PASSES:-90} scale=${SCALE:-1} name=q-$s > out/q-$s.txt 2>&1 & done; wait
grep -h -A12 FAILED $(printf 'out/q-%s.txt ' "$@"); grep -H 'pass 4' $(printf 'out/q-%s.txt ' "$@")
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/w" shelved-dev node -e "
const s=require('sharp');(async()=>{let x=0,h=0;const c=[];for(const n of process.argv.slice(1)){const m=await s('/w/out/q-'+n+'.png').metadata();c.push([n,x,m.height]);x+=m.width+10;h=Math.max(h,m.height)}
await s({create:{width:x,height:h,channels:4,background:'#8a6a48'}}).composite(c.map(([n,left,H])=>({input:'/w/out/q-'+n+'.png',left,top:h-H}))).png().toFile('/w/out/quick.png')})()" "$@"
