import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
for(let file of ['app.mjs','layouts.mjs','config.mjs','index.html','eyes.svg','style.css','qr.js','QR-LICENSE.txt','words.mjs'])copyFileSync(file,'dist/'+file)
