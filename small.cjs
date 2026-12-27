const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server']})
 try{
 const pages=[],errors=[]
 const click=(p,a)=>p.click('[data-a="'+a+'"]')
 async function add(){
  const p=await b.newPage({viewport:{width:390,height:844}})
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept())
  await p.goto(pages.length?pages[0].url():'http://localhost:8787/')
  await p.fill('#name','Player'+pages.length)
  await click(p,pages.length?'join':'create')
  await p.waitForSelector('.code');pages.push(p)
 }
 for(let i=0;i<3;i++)await add()
 const h=pages[0]
 await h.click('.setup summary');await h.waitForSelector('#mode')
 assert.equal(await h.inputValue('#limit'),'5')
 assert.deepEqual(await h.locator('#mode option').allTextContents(),['Random','2+1','1+1+1'])
 assert.equal(await h.inputValue('#boost'),'1.5× points')
 assert.equal(await h.inputValue('#mode'),'Random')
 await h.selectOption('#limit','Unlimited')
 assert.equal(await h.isVisible('#boost'),false)
 await h.selectOption('#limit','5')
 await h.selectOption('#topic','Custom')
 await h.fill('#custom','cat,dog,mouse,fish')
 await add()
 await h.waitForFunction(()=>document.querySelectorAll('#mode option').length===4)
 assert.deepEqual(await h.locator('#mode option').allTextContents(),['Random','2+2','1+2+1','1+1+1+1'])
 assert.equal(await h.evaluate(()=>document.activeElement.id),'custom')
 await h.selectOption('#topic','Random')
 await h.selectOption('#limit','3')
 for(let mode of ['1+2+1','1+1+1+1','Random']){
 if(!await h.isVisible('#mode'))await h.click('.setup summary')
 await h.selectOption('#mode',mode)
 await click(h,'start')
 const words=await Promise.all(pages.map(async p=>{await click(p,'reveal');const word=await p.innerText('.secret strong');await click(p,'reveal');return word}))
 if(mode!=='Random')assert.equal(new Set(words).size,mode.split('+').length)
 await click(h,'open')
 for(let [i,p] of pages.entries()){
  let j=words.findIndex((w,k)=>k!==i&&words[i]===w)
  let pick=()=>p.getByRole('button',{name:j===-1?'I have no partner':'Player'+j,exact:true}).click()
  await pick()
  if(mode==='1+1+1+1'){
   for(let k=0;k<3;k++)await p.locator('button[data-a^="add"]:enabled').first().click()
   assert.equal(await p.locator('.slot').count(),3)
   await click(p,'change');await pick();assert.equal(await p.locator('.slot').count(),0)
  }
  await click(p,'submit')
 }
 for(let p of pages){
  await p.waitForSelector('.win')
  assert.match(await p.innerText('main'),mode==='Random'?/Final round · \+3/:/\+2 points for you/)
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 }
 if(mode!=='Random'){await click(h,'next');await h.waitForSelector('.code')}else assert.match(await h.innerText('main'),/Tie ·/)
 console.log(mode,'passed')
 }
 await click(h,'reset')
 await h.click('.setup summary');await h.waitForSelector('#limit')
 assert.equal(await h.inputValue('#limit'),'5')
 assert.equal(await h.inputValue('#mode'),'Random')
 assert.equal(await h.inputValue('#boost'),'1.5× points')
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
