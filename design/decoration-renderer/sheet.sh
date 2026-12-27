#!/bin/bash
# sheet.sh <name> <columns> : puts out/<name>-00.png and so on onto one picture, out/<name>-sheet.png, only to look at
here=$(cd "$(dirname "$0")" && pwd)
docker run --rm --user "$(id -u):$(id -g)" -v "$here:/w" shelved-dev node -e "
const s=require('sharp'),fs=require('fs');(async()=>{const [name,columns]=['$1',$2];const files=fs.readdirSync('/w/out').filter(f=>f.startsWith(name+'-')&&/-\d\d\.png/.test(f)).sort()
const {width,height}=await s('/w/out/'+files[0]).metadata()
await s({create:{width:width*columns,height:height*Math.ceil(files.length/columns),channels:4,background:'#0000'}}).composite(files.map((f,i)=>({input:'/w/out/'+f,left:i%columns*width,top:Math.floor(i/columns)*height}))).png().toFile('/w/out/'+name+'-sheet.png')})()"
