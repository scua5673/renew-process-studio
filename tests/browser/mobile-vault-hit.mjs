import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';

// A locator tap would scroll the row into view, masking the short-screen bug.
export async function checkVaultHit(page,frame){
  const row=frame.locator('#drillFiles .vcard').filter({hasText:'가상 간격 훈련'}).first();
  await row.waitFor();
  await frame.waitForFunction(()=>{
    const item=Array.from(document.querySelectorAll('#drillFiles .vcard')).find(r=>r.textContent.includes('가상 간격 훈련'));
    return ['.vc-act.edit','.vc-more'].every(selector=>{
      const button=item?.querySelector(selector);
      if(!button)return false;
      const b=button.getBoundingClientRect();
      return b.bottom<=innerHeight&&button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    });
  },null,{timeout:6000});
  const more=await row.locator('.vc-more').boundingBox();
  await page.touchscreen.tap(Math.round(more.x+more.width/2),Math.round(more.y+more.height/2));
  await frame.locator('#vMenu').waitFor({timeout:4000});
  assert.equal(await frame.locator('#vCreateChooser').isVisible(),false);
  await frame.locator('#sessionView .df-ttl').tap();
  await frame.locator('#vMenu').waitFor({state:'hidden'});
  await frame.locator('#dfNew').tap();
  await frame.locator('#vCreateChooser .vcc-x').tap();
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const browsers={};
  SIZES.phone.engine=process.env.PS_BROWSER_ENGINE||'chromium';
  try{
    for(const [width,height] of [[375,812],[320,568]]){
      SIZES.phone.ctx.viewport={width,height};
      const fx=await startFixture();
      try{
        const {page,context}=await openApp(fx,'phone',{browsers,phoneStart:true});
        const f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
        await page.locator('#coachHome [data-kind=train]').first().tap();
        await page.locator('#studioFab').tap();
        await page.locator('#mobileStudioTools [data-id=quick]').tap();
        await f.locator('#ph-epName').fill('가상 간격 훈련');
        await f.locator('#ph-epName').blur();
        await page.locator('#mobileStudioTools [data-id=pitch]').tap();
        await page.locator('#studioRibbon button').last().tap();
        await checkVaultHit(page,f);
        await f.locator('.vc-act.edit:visible').first().tap();
        await f.locator('#phTrain').waitFor();
        console.log('mobile vault buttons passed',width,height);
        await context.close();
      }finally{await fx.close();}
    }
  }finally{for(const b of Object.values(browsers))await b.close();}
}
