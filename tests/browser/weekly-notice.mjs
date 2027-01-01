import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {openApp, pw, root, startFixture, WT} from '../fixtures/team-app.mjs';

// The fixture intercepts all traffic. No real workspace, uploads or OS share sheet.
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/weekly-notice');
fs.mkdirSync(out,{recursive:true});
const color='#1848ad';
const teamName='한강 FC U15';

// A fictional shield, its monogram and river made entirely from vector paths.
function drawShield(blue){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=320;
  const ctx=canvas.getContext('2d');
  const navy='#081d4f', paper='#fffef3', gold='#ffcb52';
  const shield=new Path2D('M160 9 Q222 36 286 36 L286 144 Q286 247 160 311 Q34 247 34 144 L34 36 Q98 36 160 9Z');
  const layers=[[1,navy],[.965,paper],[.93,gold],[.88,navy],[.84,blue]];
  for(const [scale,fill] of layers){
    ctx.save();ctx.translate(160,160);ctx.scale(scale,scale);ctx.translate(-160,-160);
    ctx.fillStyle=fill;ctx.fill(shield);ctx.restore();
  }
  function shape(d,fill){ctx.fillStyle=fill;ctx.fill(new Path2D(d));}
  shape('M160 36 Q217 60 266 56 L266 142 Q266 226 160 286Z','#123883');
  for(const x of [118,160,202]){
    ctx.save();ctx.translate(x,x===160?65:73);
    shape('M0 -15 L4 -5 L15 -5 L6 2 L9 13 L0 7 L-9 13 L-6 2 L-15 -5 L-4 -5Z',gold);
    ctx.restore();
  }
  shape('M81 103H106V138H130V103H155V192H130V160H106V192H81Z',paper);
  shape('M168 103H240V125H193V139H229V159H193V192H168Z',paper);
  shape('M70 204 Q101 217 147 206 Q196 193 250 205 L239 222 Q196 211 153 224 Q105 235 84 222Z',gold);
  shape('M106 241 Q126 245 161 236 Q186 229 222 235 L205 249 Q181 246 155 254 Q140 258 124 255Z',paper);
  return canvas.toDataURL('image/png');
}

function seed(fx,emblem){
  const row=k=>fx.db.get(WT+'|'+k);
  const roster=JSON.parse(row('scout_tool_v1').v);
  Object.assign(roster.meta,{color,emblem});
  row('scout_tool_v1').v=JSON.stringify(roster);
  const schedule=JSON.parse(row('process_coach_v1').v);
  const week=schedule.weeks[0]=schedule.weeks[0].map(({d,n})=>({d,n,trainings:[],rest:false,board:{}}));
  const training=(time,place,slot)=>({time,place,slot,blocks:[],note:'비공개 코치 메모'});
  Object.assign(week[0],{off:true,board:{sched:'OFF'}});
  week[1].trainings.push(training('16:00','한강 1구장','t1'));
  week[2].trainings.push(training('09:30','체력 훈련실','t2'),training('16:00','한강 2구장','t3'));
  week[3].meeting='15:30 영상 미팅';
  week[3].board={meet:week[3].meeting,meets:[week[3].meeting]};
  week[4].trainings.push(training('15:00','한강 1구장','t4'));
  for(const i of [1,2,4])week[i].board.sched='훈련';
  week[5].match={time:'14:00',opp:'새빛 유나이티드',kind:'official',place:'한강 주경기장'};
  week[5].board={sched:'경기',time:week[5].match.time,opp:week[5].match.opp};
  row('process_coach_v1').v=JSON.stringify(schedule);
}

function mockShare(){
  const calls=window.noticeCalls={files:[],error:'AbortError',canShare:true,drawn:[],revoked:[]};
  const revoke=URL.revokeObjectURL.bind(URL);
  URL.revokeObjectURL=url=>{calls.revoked.push(url);revoke(url);};
  const draw=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
    if(this.canvas.width===1080)calls.drawn.push(String(text));
    return draw.call(this,text,...args);
  };
  Object.defineProperties(navigator,{
    canShare:{configurable:true,value:({files})=>calls.canShare&&files?.length===1&&files[0].type==='image/png'},
    share:{configurable:true,value:async({files})=>{
      const file=files[0];
      calls.files.push({count:files.length,name:file.name,type:file.type,size:file.size});
      if(calls.error)throw new DOMException('Simulated share error',calls.error);
      const reader=new FileReader();
      reader.onload=()=>{calls.png=reader.result.split(',')[1];};
      reader.readAsDataURL(file);
    }}
  });
}

async function run(engine){
  const phone=engine==='webkit',size=phone?'phone':'desktop';
  const fx=await startFixture({teamName});
  const browser=await pw[engine].launch({headless:true,...(!phone&&process.env.PS_CHROME_PATH?{executablePath:process.env.PS_CHROME_PATH}:{})});
  const file=tag=>path.join(out,engine+'-'+tag+'.png');
  try{
    const blank=await browser.newPage();
    seed(fx,await blank.evaluate(drawShield,color));
    await blank.close();
    const {page,blocked,logs}=await openApp(fx,size,{browsers:{[engine]:browser},init:{fn:mockShare},phoneStart:phone});
    // WebKit also routes in-memory PNG URLs through Playwright. They are not disk paths.
    await page.context().route(u=>u.protocol==='blob:' && u.origin===fx.base,route=>route.continue());
    const downloads=[];
    page.on('download',d=>downloads.push(d));
    await page.locator('#appSeg [data-team-hub]').first().click();
    await page.locator(phone?'#teamBottom [data-tb="training"]':'#teamNav [data-team-key="training"]').click();
    const frame=await (await page.waitForSelector('#fProcess')).contentFrame();
    await frame.waitForFunction(()=>typeof week!=='undefined'&&week?.[5]?.match?.opp==='새빛 유나이티드'&&window.PSPerms);
    await frame.locator(phone?'#psPhBar .sg button[data-sv="week"]':'#vtoggle div[data-v="week"]').click();
    const open=frame.locator('#weeklyNoticeOpen');
    await open.waitFor();
    const before=await frame.evaluate(()=>JSON.stringify(week));
    await page.screenshot({path:file('week')});
    if(phone)await open.tap();else await open.click();
    const dialog=frame.locator('dialog#weeklyNotice[open]');
    await dialog.waitFor();
    const preview=dialog.locator('img#weeklyNoticePreview');
    await preview.waitFor({timeout:12000}).catch(async error=>{
      console.error(blocked.slice(-4),logs.filter(m=>m.type==='error').slice(-3));
      await page.screenshot({path:file('failed')});
      console.error(await frame.evaluate(()=>[document.querySelector('#weeklyNotice').innerText,window.noticeCalls.drawn.length,window.PSTeamEmblem.read(window).mode,typeof PSWeeklyNoticeData]));
      throw error;
    });
    await preview.evaluate(el=>el.decode());
    const image=await preview.evaluate(el=>({src:el.src,width:el.naturalWidth,height:el.naturalHeight}));
    assert.match(image.src,/^blob:/);
    assert.equal(image.width,1080);
    assert.ok(image.height>0);
    const branding=await preview.evaluate(img=>{
      const c=document.createElement('canvas').getContext('2d');
      c.drawImage(img,0,0);
      const pixel=(x,y)=>Array.from(c.getImageData(x,y,1,1).data);
      return {header:pixel(2,2),crest:pixel(118,104)};
    });
    assert.deepEqual(branding.header,[24,72,173,255]);
    assert.notDeepEqual(branding.crest,branding.header,'구단 로고 표시');
    assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'공유 창 가로 넘침');
    await page.screenshot({path:file('dialog')});
    const share=dialog.locator('#weeklyNoticeShare');
    const message=dialog.locator('#weeklyNoticeMessage');
    // Use the two existing previews. A rejected share must not erase the logo notice.
    async function checkRetries(note){
      const attempt=async error=>{
        const count=await frame.evaluate(error=>{
          noticeCalls.error=error;
          return noticeCalls.files.length+1;
        },error);
        if(phone)await share.tap();else await share.click();
        await frame.waitForFunction(n=>noticeCalls.files.length===n&&!document.getElementById('weeklyNoticeShare').disabled,count);
        return message.textContent();
      };
      const denied=await attempt('NotAllowedError');
      assert.match(denied,/저장한 뒤 카카오톡/);
      if(note)assert.ok(denied.includes(note),'공유 오류와 로고 안내를 함께 표시');
      assert.equal(await attempt('NotAllowedError'),denied,'재실패 시 안내를 중복 없이 유지');
      assert.equal(await attempt(''),note,'공유 성공 시 이전 오류만 제거');
      assert.equal(await attempt('AbortError'),note,'취소 시 이전 오류를 다시 표시하지 않음');
    }
    await share.click();
    await frame.waitForFunction(()=>noticeCalls.files.length===1);
    assert.ok(await dialog.isVisible(),'사용자가 취소하면 다시 공유 가능');
    assert.equal(downloads.length,0,'공유를 취소하면 내려받지 않는다');
    await frame.evaluate(()=>{noticeCalls.error='';});
    await share.click();
    await frame.waitForFunction(()=>noticeCalls.png);
    const {files,png,drawn}=await frame.evaluate(()=>noticeCalls);
    assert.equal(files.length,2);
    assert.equal(files[1].count,1);
    assert.match(files[1].name,/\.png$/i);
    assert.equal(files[1].type,'image/png');
    const bytes=Buffer.from(png,'base64');
    assert.equal(bytes.length,files[1].size);
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16),1080);
    assert.equal(bytes.readUInt32BE(20),image.height);
    for(const value of [teamName,'16:00','09:30','15:30','한강 1구장','체력 훈련실','한강 주경기장','경기 vs 새빛 유나이티드']){
      assert.ok(drawn.includes(value),value);
    }
    assert.doesNotMatch(drawn.join(' '),/비공개 코치 메모|가상 선수|영상 미팅/);
    await checkRetries('');
    if(!await dialog.isVisible())await open.click();
    const downloaded=page.waitForEvent('download');
    await dialog.locator('#weeklyNoticeSave').click();
    const download=await downloaded;
    assert.match(download.suggestedFilename(),/\.png$/i);
    await download.saveAs(file('notice'));
    assert.deepEqual(fs.readFileSync(file('notice')),bytes,'저장한 PNG와 공유 파일 일치');
    assert.equal(downloads.length,1);
    assert.equal(await frame.evaluate(()=>JSON.stringify(week)),before,'기존 일정 보존');
    if(!await dialog.isVisible())await open.click();
    await preview.waitFor();
    await frame.evaluate(phone=>{
      noticeCalls.drawn.length=0;
      if(!phone){
        noticeCalls.canShare=false;
        Object.defineProperty(navigator,'clipboard',{value:{write:async items=>{
          const b=await items[0].getType('image/png');
          noticeCalls.copied=b.size;
        }}});
      }
    },phone);
    await dialog.locator('#weeklyNoticePlaces').click();
    await frame.waitForFunction(prev=>{
      const el=document.querySelector('#weeklyNoticePreview');
      return !el.hidden&&el.src!==prev&&el.naturalWidth===1080;
    },image.src);
    const hiddenPlaces=await frame.evaluate(()=>noticeCalls.drawn.join(' '));
    assert.match(hiddenPlaces,/경기 vs 새빛 유나이티드/);
    assert.doesNotMatch(hiddenPlaces+' '+await preview.getAttribute('alt'),/한강 [12]구장|체력 훈련실|한강 주경기장/);
    if(!phone){
      assert.ok(await share.isHidden());
      await dialog.locator('#weeklyNoticeCopy').click();
      await frame.waitForFunction(()=>noticeCalls.copied>0);
    }
    // Simulate a local schedule change between preview and export.
    await frame.evaluate(()=>{
      const session=week[1].trainings[0],time=session.time;
      session.time='08:00';
      document.querySelector('#weeklyNoticeSave').click();
      session.time=time;
    });
    assert.ok(await preview.isHidden(),'수정 전 파일 폐기');
    assert.ok(await dialog.locator('#weeklyNoticeSave').isHidden());
    assert.equal(await frame.evaluate(()=>JSON.stringify(week)),before);
    await dialog.locator('#weeklyNoticeClose').click();
    // A blank week must not look like seven rest days. Restore the original
    // in the same task so no storage or sync handler sees the temporary week.
    await frame.evaluate(()=>{
      const original=week;
      try{
        week=blankWeek();
        document.querySelector('#weeklyNoticeOpen').click();
      }finally{week=original;}
    });
    assert.match(await dialog.locator('#weeklyNoticeLoading').innerText(),/표시할 일정이 없습니다/);
    assert.ok(await dialog.locator('#weeklyNoticePlaces').isHidden(),'빈 주에는 장소 선택도 숨긴다');
    assert.ok(await dialog.locator('#weeklyNoticeSave').isHidden());
    await dialog.locator('#weeklyNoticeClose').click();
    await frame.evaluate(()=>{
      noticeCalls.canShare=true;
      const read=PSTeamEmblem.read;
      window.restoreEmblem=()=>{PSTeamEmblem.read=read;};
      PSTeamEmblem.read=w=>({...read(w),emblem:'',color:'#ffed75'});
    });
    await open.click();
    await preview.waitFor();
    const logoNote=await message.textContent();
    assert.match(logoNote,/팀 이름만/);
    await checkRetries(logoNote);
    assert.ok((await preview.getAttribute('alt')).includes(teamName));
    assert.deepEqual(await preview.evaluate(img=>{
      const c=document.createElement('canvas').getContext('2d');
      c.drawImage(img,0,0);
      return Array.from(c.getImageData(2,2,1,1).data);
    }),[255,237,117,255]);
    // The shell puts the schedule into read-only mode on a permission change.
    await frame.evaluate(()=>{
      document.body.classList.add('ps-player-schedule');
      document.querySelector('#weeklyNoticeSave').click();
    });
    await dialog.waitFor({state:'hidden'});
    await frame.evaluate(()=>{
      document.querySelector('#weeklyNoticeOpen').click();
      restoreEmblem();
    });
    assert.ok(await open.isHidden(),'읽기 전용 화면에서 공유 차단');
    await frame.evaluate(()=>{
      document.body.classList.remove('ps-player-schedule');
      window.dispatchEvent(new StorageEvent('storage',{key:'ps_ws_switch_guard_v1'}));
    });
    await open.click();
    await preview.waitFor();
    assert.equal(downloads.length,1);
    const currentURL=await preview.evaluate(el=>el.src);
    // A workspace switch starts in the shell. Its storage event reaches the schedule iframe.
    await page.evaluate(()=>localStorage.setItem('ps_ws_switch_guard_v1',JSON.stringify({at:Date.now(),token:'fixture-switch'})));
    await dialog.waitFor({state:'hidden',timeout:5000});
    await frame.waitForFunction(url=>noticeCalls.revoked.includes(url),currentURL,{timeout:5000});
    console.log(JSON.stringify({engine,size,width:image.width,height:image.height,bytes:bytes.length,ok:true}));
  }finally{
    await browser.close();
    await fx.close();
  }
}

for(const engine of process.env.PS_BROWSER_ENGINE?[process.env.PS_BROWSER_ENGINE]:['chromium','webkit'])await run(engine);
