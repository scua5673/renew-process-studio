import assert from 'node:assert/strict';
import {startFixture,openApp} from './fixtures/team-app.mjs';
const fixture=await startFixture(),browsers={};
try{
 const {page}=await openApp(fixture,'desktop',{browsers,homeStart:true});
 page.setDefaultTimeout(9000);
 const home=page.locator('#coachHome:visible');
 await home.getByRole('button',{name:'훈련 설계'}).click();
 await page.getByRole('button',{name:'저장된 훈련 불러오기'}).click();
 await page.getByRole('searchbox',{name:'자료명 검색'}).fill('6대2');
 await page.getByRole('button',{name:'예시 · 6대2 이동 론도'}).click();
 await page.getByRole('button',{name:'훈련 설계 열기'}).click();
 const board=page.frameLocator('#fBoard');
 await board.locator('#editorModal.on').waitFor();
 assert.equal(await board.locator('#epName').inputValue(),'6대2 이동 론도');
 const frame=page.frames().find(f=>f.url().includes('/board.html'));
 assert.equal(await frame.evaluate(()=>editorTrainings[0].frames?.length||__animFrames()?.length),8);
 await board.locator('#epNameTop').fill('저장 복원 확인');
 await board.locator('#editorDone').click();
 await frame.waitForFunction(async()=> (await libGet()).some(row=>row.name==='저장 복원 확인'));
 await page.locator('#appSeg [aria-label="훈련 설계"]').click();
 await page.getByRole('button',{name:'저장된 훈련 불러오기'}).click();
 await page.getByRole('searchbox').fill('저장 복원 확인');
 await page.getByRole('button',{name:'훈련 설계 열기'}).click();
 await board.locator('#editorModal.on').waitFor();
 assert.equal(await frame.evaluate(()=>editorFileName),'저장 복원 확인');
 assert.equal(await frame.evaluate(()=>editorTrainings[0].frames.length),8);
 console.log('6대2 이동 론도 · 훈련 편집 · 8장면 확인');
}finally{for(const b of Object.values(browsers))await b.close();await fixture.close()}
