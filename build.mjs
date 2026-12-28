import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
for(let file of ['app.mjs','layouts.mjs','fx.mjs','config.mjs','index.html','pair-192.png','pair-512.png','manifest.webmanifest','eyes.svg','style.css','qr.js','QR-LICENSE.txt','deck.mjs','round-preview.jpg','round-demo.mp4','round-demo.webm'])copyFileSync(file,'dist/'+file)
