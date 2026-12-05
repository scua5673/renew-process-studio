// 세로(릴스 · 단톡방) 판 — 1080×1920. 앱은 900×1200 창에서 찍어 1.2배(1080×1440)로 놓고 위에 제목 띠(200), 아래에 자막 띠(280).
// 녹화는 rec.mjs 의 recorder 그대로. 시험이 아니다.
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
export const RW=900,RH=1200,OW=1080,TOP=200,MID=1440,BOT=280;
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
export async function buildReel(page,rec,{out,title,kicker='PROCESS STUDIO',target=28,origin,poster}){
  const dir=path.dirname(rec.frames[0].p),speed=Math.max(1,rec.end/1000/target),n=rec.caps.length;
  const p2=await page.context().newPage();await p2.goto(origin+'/start/install.html');
  const font="font-family:'Pretendard Variable',Pretendard,sans-serif";
  const snap=async(w,h,html,file)=>{await p2.setViewportSize({width:w,height:h});await p2.evaluate(h=>{document.documentElement.innerHTML=h;},html);
    await p2.evaluate(()=>document.fonts.ready);await p2.waitForTimeout(150);await p2.screenshot({path:file});};
  await snap(OW,TOP,'<body style="margin:0;background:#12151B;height:'+TOP+'px;display:flex;flex-direction:column;justify-content:center;padding:0 56px;box-sizing:border-box;overflow:hidden;'+font+'">'
    +'<span style="color:#A98BFF;font-size:26px;font-weight:800;letter-spacing:.14em">'+esc(kicker)+'</span>'
    +'<span style="color:#fff;font-size:62px;font-weight:800;letter-spacing:-.02em;margin-top:8px;white-space:nowrap">'+esc(title)+'</span></body>',path.join(dir,'top.png'));
  for(let i=0;i<n;i++){let dots='';for(let k=0;k<n;k++)dots+='<i style="width:'+(k===i?44:14)+'px;height:14px;border-radius:7px;background:'+(k===i?'#7C4DFF':'#3A404B')+'"></i>';
    await snap(OW,BOT,'<body style="margin:0;background:#12151B;height:'+BOT+'px;display:flex;flex-direction:column;justify-content:center;gap:26px;padding:0 56px 20px;box-sizing:border-box;overflow:hidden;'+font+'">'
      +'<div style="display:flex;align-items:center;gap:22px"><span style="flex:none;width:64px;height:64px;border-radius:50%;background:#7C4DFF;color:#fff;font-weight:800;font-size:32px;display:flex;align-items:center;justify-content:center">'+(i+1)+'</span>'
      +'<span style="color:#fff;font-size:44px;font-weight:700;letter-spacing:-.02em;line-height:1.25;word-break:keep-all">'+esc(rec.caps[i].text)+'</span></div>'
      +'<div style="display:flex;gap:10px;padding-left:86px">'+dots+'</div></body>',path.join(dir,'cap'+i+'.png'));}
  await p2.close();
  let list='';for(let i=0;i<rec.frames.length;i++){const f=rec.frames[i],nx=i+1<rec.frames.length?rec.frames[i+1].t:rec.end;list+="file '"+f.p+"'\nduration "+(Math.max(1,nx-f.t)/1000/speed).toFixed(4)+'\n';}
  list+="file '"+rec.frames[rec.frames.length-1].p+"'\n";fs.writeFileSync(path.join(dir,'list.txt'),list);
  const args=['-y','-f','concat','-safe','0','-i',path.join(dir,'list.txt'),'-loop','1','-i',path.join(dir,'top.png')];
  for(let i=0;i<n;i++)args.push('-loop','1','-i',path.join(dir,'cap'+i+'.png'));
  let fc='[0:v]fps=30,scale='+OW+':'+MID+':flags=lanczos,pad='+OW+':'+(TOP+MID+BOT)+':0:'+TOP+':color=0x12151B[p];[p][1:v]overlay=0:0[b0]';
  for(let i=0;i<n;i++){const c=rec.caps[i];fc+=';[b'+i+']['+(i+2)+":v]overlay=0:"+(TOP+MID)+":enable='between(t,"+(c.a/1000/speed).toFixed(3)+','+(c.b/1000/speed+(i===n-1?9:0)).toFixed(3)+")'[b"+(i+1)+']';}
  args.push('-filter_complex',fc,'-map','[b'+n+']','-t',(rec.end/1000/speed).toFixed(3),'-c:v','libx264','-preset','slow','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart','-an',out);
  execFileSync('ffmpeg',args,{stdio:['ignore','ignore','pipe']});
  if(poster)execFileSync('ffmpeg',['-y','-sseof','-1.5','-i',out,'-frames:v','1','-q:v','3',poster],{stdio:'ignore'});
  return {speed,sec:rec.end/1000/speed,frames:rec.frames.length};
}
// 대본 공통 틀 — 합성 팀을 900×1200 창으로 열고 body(ctx) 를 녹화해 세로 영상으로 묶는다
export async function runReel({name,title,kicker='PROCESS STUDIO · 팀 운영',target=27,pre,body}){
  const {startFixture,openApp,SIZES}=await import('../../tests/fixtures/team-app.mjs'),{recorder}=await import('./rec.mjs');
  const out=path.resolve(process.argv[2]||name+'.mp4'),tmp=out.replace(/\.mp4$/,'')+'-frames',DBG=process.env.DBG;
  const TALL=!!process.env.TALL,{build,W,H}=await import('./rec.mjs');   /* 기본은 컴퓨터 화면(가로 1280×720) — TALL=1 이면 예전 세로 틀 */
  SIZES.desktop.ctx={viewport:TALL?{width:RW,height:RH}:{width:W,height:H},deviceScaleFactor:1};
  const fx=await startFixture(),browsers={};let code=0;
  try{const {page}=await openApp(fx,'desktop',{browsers}),origin=new URL(page.url()).origin;
    await page.waitForTimeout(3000);await page.addStyleTag({content:'#psSyncStrip{visibility:hidden}'});
    const shot=n=>DBG?page.screenshot({path:path.join(path.dirname(out),name+'-'+n+'.png')}):0;
    if(pre)await pre({page});   /* 녹화 전에 해 둘 준비(영상엔 안 나온다) */
    const R=await recorder(page,tmp);
    const team=async key=>{await R.clickOn(page.locator('#appSeg [data-team-hub]'),600);await R.wait(600);await R.clickOn(page.locator('#teamNav [data-team-key="'+key+'"]'),600);
      return (await page.waitForSelector('#fScout',{state:'attached'})).contentFrame();};
    const on=async(loc,ms)=>{await loc.scrollIntoViewIfNeeded();await R.wait(250);await R.clickOn(loc,ms);};
    const write=async(loc,text,d=55)=>{await on(loc);await R.type(text,d);};
    await body({page,fx,R,shot,team,on,write,...R});
    const rec=await R.stop();
    const r=TALL?await buildReel(page,rec,{out,title,kicker,target,origin,poster:out.replace(/\.mp4$/,'.jpg')}):await build(page,rec,{out,title,target,origin});
    console.log(JSON.stringify({out,...r,real:rec.end/1000,size:fs.statSync(out).size}));
    if(!DBG)fs.rmSync(tmp,{recursive:true,force:true});
  }catch(e){console.error(e);code=1;}finally{for(const b of Object.values(browsers))await b.close();process.exit(code);}
}
