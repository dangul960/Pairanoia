const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--no-proxy-server']})
 try{
  for(const touch of [true,false]){
   const p=await b.newPage({viewport:{width:390,height:844},isMobile:touch,hasTouch:touch})
   await p.goto('http://localhost:8787/')
   const press=selector=>touch?p.tap(selector):p.click(selector)
   const clean=async()=>assert.equal(await p.locator('button[data-hover],button:focus-visible').count(),0)
   if(!touch){
    await p.hover('[data-a=show]')
    assert.equal(await p.locator('button[data-hover]').count(),1)
   }
   await press('[data-a=show]');await clean()
   await press('[data-a=back]');await clean()
   await press('[data-a=rules]');await clean()
   await press('#dismiss');await clean()
   await p.keyboard.press('Shift+Tab')
   assert.equal(await p.locator(':focus-visible').count(),1)
   await p.close()
  }
  console.log('Touch, mouse, keyboard passed')
 }finally{await b.close()}
})()
