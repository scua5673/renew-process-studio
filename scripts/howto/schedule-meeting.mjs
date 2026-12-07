// «일정 회의 자료 PDF» 영상(3.412) — node scripts/howto/schedule-meeting.mjs <out.mp4>
import {runReel} from './reel.mjs';
let pf;
await runReel({name:'schedule-meeting',title:'일정 회의 자료 PDF',target:28,
  pre:async({page})=>{   /* 녹화 전: 일정을 열고 예시 한 주를 넣는다(시험 sched-meeting-3409 와 같은 모양) */
    await page.evaluate(()=>{document.querySelector('#appSeg [data-team-hub]').click();});await page.waitForTimeout(600);
    await page.evaluate(()=>{document.querySelector('#teamNav [data-team-key="training"]').click();});
    pf=await (await page.waitForSelector('#fProcess',{state:'attached'})).contentFrame();
    await pf.waitForFunction(()=>typeof week!=='undefined'&&week&&week.length===7&&window.PSSchedMeeting&&window.PSPdfExport,null,{timeout:30000});
    await page.waitForTimeout(2500);
    await pf.addStyleTag({content:':has(> #schedSyncNow){visibility:hidden}'});
    await pf.evaluate(()=>{
      const TH='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80" fill="#1b8044"/><rect x="6" y="6" width="108" height="68" fill="none" stroke="#fff" stroke-width="1.5"/><line x1="60" y1="6" x2="60" y2="74" stroke="#fff" stroke-width="1.5"/><circle cx="60" cy="40" r="10" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="38" cy="30" r="4" fill="#1a2f5c"/><circle cx="46" cy="52" r="4" fill="#1a2f5c"/><circle cx="74" cy="36" r="4" fill="#d12f38"/><circle cx="82" cy="50" r="4" fill="#d12f38"/></svg>';
      const mk=(i,time,rpe,chips,slot)=>{const d=week[i];d.off=false;d.rest=false;const b=dayBoard(d);b.sched='훈련';
        d.trainings.push({time,slot,blocks:[],load:rpe==='rec'?{rec:true}:(rpe?{rpe}:undefined)});
        ['trains','trainSlot','trainData','trainThemes'].forEach(k=>{b[k]=b[k]||[];});
        chips.forEach(c=>{const k=b.trains.length;b.trains[k]=c[0];b.trainSlot[k]=slot;b.trainData[k]={minutes:c[1],sets:c[2]||1,thumb:c[3]?TH:''};b.trainThemes[k]='';});};
      week.forEach(d=>{d.trainings=[];delete d.match;d.board={};d.off=false;});
      mk(0,'16:00','rec',[['회복 조깅',40]],'s0');
      mk(1,'16:00',7,[['론도 4v2',15,1,1],['후방 빌드업 7v5',3,6,1],['전환 게임',4,4,1]],'s1');
      mk(2,'16:00',8,[['압박 유도 6v4',4,4,1],['미니게임 8v8',10,2,1]],'s2');
      mk(3,'16:00',6,[['패턴 플레이',15,1,1],['세트피스',20,1,1]],'s3');
      mk(4,'16:00',4,[['경기 전 활성화',30,1,1]],'s4');
      week[5].match={opp:'한빛고',time:'14:00',kind:'official'};week[5].board={sched:'경기',opp:'한빛고'};
      week[6].off=true;week[6].board={sched:'OFF'};
      try{recomputeMD();}catch(e){console.warn(e);}
      try{syncViews(false);}catch(e){console.warn(e);}
    });
    await page.waitForTimeout(1200);
  },
  body:async({page,R,shot,on,cap,wait})=>{
    const wheel=async(dy,n=1)=>{for(let i=0;i<n;i++){await page.mouse.wheel(0,dy);await wait(350);}};
    cap('«팀 운영» › «일정» — 이번 주 일정에서 «PDF»를 누릅니다');await wait(1500);await shot(1);
    await on(pf.locator('button[onclick^="exportPDF((wkMode"]'),700);
    await pf.waitForSelector('#psPdfX.on');await wait(1600);await shot(2);
    cap('«모양»에서 «회의 자료»를 고릅니다');
    await on(pf.locator('#psPdfX [data-pxo="style"][data-v="meet"]'),700);
    await pf.waitForFunction(()=>{const d=document.querySelector('#psPdfX iframe').contentDocument;return d&&d.querySelectorAll('#printDoc.pl-meet .ponepage').length>=4;},null,{timeout:20000});
    await wait(2000);await shot(3);
    cap('한눈에 · 달력 · 날짜별 세션 · 회의 메모가 한 묶음으로');
    const box=await pf.locator('#psPdfX iframe').boundingBox();await R.glide(box.x+box.width/2,box.y+box.height/2,500);
    await wheel(260,7);await wait(900);await shot(4);
    cap('«가용인원 넣기» — 날마다 몇 명이 훈련하는지도 한 장');
    await on(pf.locator('#psPdfX [data-pxo="avail"][data-v="on"]'),700);
    await pf.waitForFunction(()=>{const d=document.querySelector('#psPdfX iframe').contentDocument;return d&&d.body&&d.body.innerText.includes('날짜별 가용인원');},null,{timeout:20000});
    await wait(1200);
    await pf.evaluate(()=>{const d=document.querySelector('#psPdfX iframe').contentDocument,h=[...d.querySelectorAll('.pmr-hd b')].find(b=>b.textContent==='날짜별 가용인원');if(h)h.closest('.ponepage').scrollIntoView({behavior:'smooth',block:'start'});});
    await wait(2800);await shot(5);
    cap('«PDF 내려받기» — 월간 · 연간 일정에도 같은 칸이 있습니다');
    const dl=pf.locator('#psPdfX button',{hasText:/PDF 내려받기/}).first();
    const [x,y]=await R.at(dl);await R.glide(x,y,700);await wait(2600);await shot(6);
  }});
