import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
for(let file of ['app.mjs','layouts.mjs','config.mjs','index.html','eyes.svg','style.css','qr.js','QR-LICENSE.txt','deck.mjs','round-preview.jpg','round-demo.mp4','round-demo.webm'])copyFileSync(file,'dist/'+file)
