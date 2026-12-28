const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server','--disable-dev-shm-usage']})
 try{
 const pages=[],errors=[],click=(p,a)=>p.click('[data-a="'+a+'"]')
 for(let i=0;i<4;i++){
  const p=await b.newPage({viewport:i===1?{width:320,height:568}:{width:390,height:844}})
  p.setDefaultTimeout(18000)
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  p.on('dialog',d=>d.accept())
  await p.addInitScript(()=>{window.pulses=[];Object.defineProperty(navigator,'vibrate',{value:x=>window.pulses.push(x)})})
  await p.goto(i?pages[0].url():'http://localhost:8787/')
  await p.fill('#name','Player'+i)
  await click(p,i?'join':'create')
  await p.waitForSelector('.code');pages.push(p)
 }
 const h=pages[0]
 const tv=await b.newPage({viewport:{width:1280,height:720}})
 tv.on('pageerror',e=>errors.push(e.message))
 await tv.goto(h.url().replace('#','?tv='))
 await tv.waitForSelector('#broadcast canvas',{timeout:10000})
 assert.equal(await tv.locator('.tvScores span').count(),4)
 await click(h,'menu');await click(h,'display')
 assert.equal(await h.innerText('.tvUrl'),tv.url())
 await h.click('#dismiss')
 await h.click('.setup summary')
 await h.waitForFunction(()=>document.querySelectorAll('#mode option').length===4)
 assert.equal(await h.inputValue('#semi'),'1.5')
 assert.equal(await h.inputValue('#multiplier'),'2')
 assert.equal(await h.inputValue('input[name=needed]:checked'),'2')
 await h.getByLabel('1 valid vote',{exact:true}).check()
 assert.equal(await h.inputValue('input[name=needed]:checked'),'1')
 await h.getByLabel('2+ valid votes',{exact:true}).check()
 await click(h,'filters')
 assert.equal(await h.locator('.topicList input').count(),102)
 await h.fill('#findTopic','coffee shop')
 await h.locator('.topicList input:visible').uncheck()
 await click(h,'applyTopics')
 assert.equal(await h.locator('#topic option[value="Coffee shop"]').count(),0)
 await h.fill('#multiplier','2.25')
 await h.selectOption('#limit','3')
 await h.screenshot({path:'/tmp/settings.png',fullPage:true})
 for(const [round,mode] of ['2+2','1+2+1','1+1+1+1'].entries()){
  if(!await h.isVisible('#mode'))await h.click('.setup summary')
  await h.selectOption('#mode',mode)
  await h.selectOption('#topic','Historical figures')
  await click(h,'start')
  if(!round){
   await h.waitForSelector('[data-a=reroll]')
   await click(h,'reroll')
   await h.waitForFunction(()=>document.querySelector('.center h2')?.textContent!=='Historical figures')
   await tv.waitForSelector('.tiles span')
   await pages[1].waitForFunction(t=>document.querySelector('.center h2')?.textContent===t,await h.innerText('.center h2'))
   await tv.screenshot({path:'/tmp/tv.png'})
  }
  let words=await Promise.all(pages.map(async p=>{
   await click(p,'reveal')
   const word=await p.innerText('.secret strong')
   assert((await p.locator('.tiles span').allTextContents()).includes(word))
   await click(p,'reveal')
   return word
  }))
  assert(await h.evaluate(()=>window.pulses.length>0))
  let board=await h.locator('.tiles span').allTextContents()
  assert.equal(new Set(board).size,16)
  for(const p of pages)assert.deepEqual(await p.locator('.tiles span').allTextContents(),board)
  if(!round){
   await h.screenshot({path:'/tmp/show.png'})
   const secret=await h.locator('.secret').elementHandle()
   await pages[3].reload();await pages[3].waitForSelector('.secret')
   assert(await secret.evaluate(el=>el.isConnected))
  }
  await h.waitForSelector('[data-a=reroll]',{state:'detached'})
  if(!round){
   // Room settings reroll still works once cards are open.
   const before=await h.innerText('.center h2')
   await click(h,'menu');await click(h,'redeal')
   await h.waitForFunction(t=>document.querySelector('.center h2')?.textContent!==t,before)
   await h.waitForSelector('dialog',{state:'hidden'})
   const topic=await h.innerText('.center h2')
   board.length=0;words.length=0
   for(const p of pages){
    await p.waitForFunction(t=>document.querySelector('.center h2')?.textContent===t,topic)
    await click(p,'reveal');words.push(await p.innerText('.secret strong'));await click(p,'reveal')
   }
   board.push(...await h.locator('.tiles span').allTextContents())
  }
  await click(h,'open')
  for(const [i,p] of pages.entries()){
   await p.waitForSelector('.grid')
   const mine=words.findIndex((w,k)=>k!==i&&w===words[i])
   if(mine<0)await p.getByText('I have no partner').click()
   else await p.getByRole('button',{name:'Player'+mine,exact:true}).click()
   assert(await p.isDisabled('[data-a=submit]'))
   for(const w of new Set(words)){
    if(w===words[i])continue
    for(let k=0;k<4;k++)if(words[k]===w)await p.getByRole('button',{name:'Player'+k,exact:true}).click()
    if(await p.getByText('Mark solo',{exact:true}).isVisible())await p.getByText('Mark solo',{exact:true}).click()
    await click(p,'word:'+board.indexOf(w))
   }
   if(i===0&&!round){
    await p.reload();await p.waitForSelector('.slot')
    await p.screenshot({path:'/tmp/ballot.png'})
   }
   assert.equal(await p.locator('.assigned:disabled').count(),new Set(words).size-1)
   assert(await p.isEnabled('[data-a=submit]'))
   assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
   await click(p,'submit')
  }
  await h.waitForSelector('.flip')
  assert(await h.evaluate(()=>Array.isArray(window.pulses.at(-1))))
  if(round===1)assert.match(await h.innerText('main'),/1\.5×/)
  if(round===2)assert.match(await h.innerText('main'),/2\.25×/)
  assert.equal(await h.locator('.flip').count(),new Set(words).size)
  for(let k=0;k<new Set(words).size;k++){
   const card=h.locator('[data-a="flip:'+k+'"]')
   const members=await card.locator('strong').count()
   await click(h,'flip:'+k)
   assert.equal(await card.locator('.pickLine').count(),members)
   assert.equal(await card.locator('.guessLine').count(),members*(new Set(words).size-1))
   if(!round&&!k)await h.screenshot({path:'/tmp/cards.png',animations:'disabled'})
   await click(h,'flip:'+k)
  }
  if(round===2){
   assert.equal(await h.locator('.award,.personName').count(),0)
   await h.screenshot({path:'/tmp/lastround.png',animations:'disabled'})
   await click(h,'finale')
   await h.waitForTimeout(2300);await h.screenshot({path:'/tmp/finale-moving.png'})
   await h.waitForTimeout(5200);await h.screenshot({path:'/tmp/finale.png',fullPage:true})
   assert(await h.locator('.podium .step').count()>0)
   assert.equal(await h.locator('.confetti').count(),0)
   assert.equal(await h.locator('.board-list .person').count(),4)
  }else await h.screenshot({path:'/tmp/results-'+round+'.png',fullPage:true,animations:'disabled'})
  assert(await h.evaluate(()=>document.body.scrollWidth<=innerWidth))
  assert.equal(await h.locator('.history:visible').count(),0)
  const first=h.locator('.personName').first()
  await first.click()
  assert.equal(await h.locator('.history:visible').count(),1)
  assert.deepEqual(await h.locator('.history:visible .line span').allTextContents(),['Guessed own team correctly:','Got exposed:','Exposed others:','Solo wins:'])
  assert.match(await h.locator('.history:visible .line b').last().innerText(),/^\d+\/\d+$/)
  await h.locator('.history:visible').screenshot({path:'/tmp/history-new.png'})
  await first.click()
  assert.equal(await h.locator('.history:visible').count(),0)
  if(round<2){await click(h,'next');await h.waitForSelector('.code')}
  console.log(mode,'passed')
 }
 await tv.waitForSelector('.podium',{timeout:25000})
 await tv.waitForTimeout(3000);await tv.screenshot({path:'/tmp/tv-final.png'})
 assert(await h.locator('.award').count()>0)
 await click(h,'rematch')
 await h.waitForSelector('.secret')
 assert.match(await h.innerText('main'),/Round 1/i)
 console.log('TV, exclusions, reroll, awards and rematch passed')
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
