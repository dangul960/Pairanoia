const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 let b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server']})
 try{
 let pages=[],err=[]
 for(let i=0;i<5;i++){
 let p=await b.newPage({viewport:i===1?{width:1280,height:850}:{width:390,height:844}})
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>err.push(e.message));p.on('dialog',d=>d.accept())
 await p.goto(i?pages[0].url():'http://localhost:8787/')
 if(!i)await p.screenshot({path:'/tmp/home.png',animations:'disabled'})
 await p.fill('#name','Guest'+i)
 await p.click(i?'[data-a=join]':'[data-a=create]')
 await p.waitForSelector('.code');pages.push(p)
 }
 let h=pages[0],click=(p,a)=>p.click('[data-a="'+a+'"]')
 await click(h,'rules')
 assert.equal(await h.evaluate(()=>document.activeElement.tagName),'ARTICLE')
 await h.keyboard.press('Shift+Tab')
 assert.equal(await h.evaluate(()=>document.activeElement.id),'dismiss')
 await h.keyboard.press('Enter')
 await h.waitForSelector('dialog',{state:'hidden'})
 await click(h,'menu')
 assert.equal(await h.evaluate(()=>document.activeElement.tagName),'ARTICLE')
 await h.mouse.click(2,2)
 await h.waitForSelector('dialog',{state:'hidden'})
 await click(h,'qr');await h.waitForSelector('canvas');assert.equal(await h.evaluate(()=>document.activeElement.tagName),'ARTICLE');await h.click('#dismiss')
 await h.getByText('Guest4',{exact:false}).first().waitFor()
 await h.screenshot({path:'/tmp/lobby.png',fullPage:true})
 await click(h,'start')
 let words=[]
 for(let p of pages){
 await click(p,'reveal');words.push(await p.innerText('.secret strong'));await click(p,'reveal')
 }
 assert.equal(new Set(words).size,3)
 await h.reload();await h.waitForSelector('.secret img')
 await h.screenshot({path:'/tmp/round.png'})
 await click(h,'open')
 for(let [i,p] of pages.entries()){
 await p.waitForSelector('.grid')
 let j=words.findIndex((w,k)=>k!==i&&words[i]===w)
 let pick=()=>p.getByRole('button',{name:j===-1?'I have no partner':'Guest'+j,exact:true}).click()
 await pick()
 if(!i){
 let add=p.locator('button[data-a^="add"]:enabled')
 await add.first().click();await p.locator('.selected').waitFor()
 await add.nth(1).click();await p.waitForSelector('.slot')
 await p.screenshot({path:'/tmp/vote.png',fullPage:true})
 await click(p,'change');await pick();assert.equal(await p.locator('.slot').count(),0)
 }
 await click(p,'submit')
 }
 for(let p of pages){
 await p.waitForSelector('.win');assert.equal(await p.locator('.win').count(),3);assert.match(await p.innerText('main'),/Solo/)
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 }
 await h.screenshot({path:'/tmp/end.png',fullPage:true});await click(h,'next');await h.waitForSelector('.code')
 assert.deepEqual(err,[]);console.log('5 sessions passed')
 }finally{await b.close()}
})()
