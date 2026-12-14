import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
try{
 SIZES.desktop={...SIZES.desktop,engine};const {page}=await openApp(fx,'desktop',{browsers});
 await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
 const f=await(await page.waitForSelector('#fBoard')).contentFrame();await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone);
 await f.evaluate(()=>{
  boardShowDefault();openEditor(null,'train');stopTrainingWizard();
  SECTIONS=[['method','훈련 방법'],['coaching','코칭 포인트'],['customProgress','발전']];
  editorTrainings=[_blankTraining('첫 훈련'),_blankTraining('둘째 훈련')];
  Object.assign(editorTrainings[0].draft,{method:'첫 훈련 방법',coaching:'첫 코칭'});
  Object.assign(editorTrainings[1].draft,{method:'둘째 훈련 방법',coaching:'둘 코칭',customProgress:'둘째 발전 내용'});
  _activateTraining(1);fillEditorPanel();
 });
 for(const per of [4,3,2,1]){
  await f.evaluate(per=>{localStorage.setItem('ps_pdf_per_page',String(per));editorExportPdf();},per);
  await f.waitForFunction(()=>{const f=document.getElementById('ppbFrame'),d=f?.contentDocument;return d?.readyState==='complete'&&PSPrintPick.docSeq(d)===f.__psDoc?.n&&d.body.textContent.includes('둘째 발전 내용');});
  const cards=await f.evaluate(()=>[...document.getElementById('ppbFrame').contentDocument.querySelectorAll('.fsx-card:not(.empty)')].map(c=>({text:c.textContent,shown:[...c.querySelectorAll('.fsx-ml b,.fsx-sec h5')].every(e=>{const r=e.getBoundingClientRect(),b=c.getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=b.top&&r.bottom<=b.bottom;}),labels:[...c.querySelectorAll('.fsx-ml b,.fsx-sec h5')].map(e=>e.textContent.replace('☞','').trim()).filter(x=>x!=='메모')})));
  assert.equal(cards.length,2);assert.ok(cards.every(c=>c.shown),'all section headings fit within their printed card');assert.equal(cards[0].labels.length,2);assert.equal(cards[1].labels.length,3);assert.ok(cards[1].labels.includes('발전'));assert.ok(cards[1].text.includes('둘째 발전 내용'));assert.ok(!cards[0].text.includes('둘째 발전 내용'));
  await f.evaluate(()=>closePrintPrevB());
 }
 console.log(JSON.stringify({engine,test:'training-pdf-sections',passed:true,layouts:[4,3,2,1]}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
