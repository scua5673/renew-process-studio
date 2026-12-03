// 사용법 영상 녹화 도우미 — 실제 앱(합성 팀 fixture)을 조작하며 화면을 프레임으로 받아 ffmpeg 로 묶는다.
// 커서 · 누름 표시는 맨 위 창에 덮어 그리고, 자막은 녹화 뒤 아래 띠로 붙인다. 시험이 아니다(run-critical 에 넣지 않는다).
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
export const W=1280,H=720,BAR=84;
export async function recorder(page,dir){
  fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  await page.evaluate(()=>{const c=document.createElement('div');c.id='__vidCur';
    c.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(640px,360px);transition:none';
    c.innerHTML='<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l15 8.5-6.6 1.6L8.6 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const r=document.createElement('div');r.id='__vidRip';r.style.cssText='position:fixed;left:0;top:0;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:3px solid #FFB300;background:rgba(255,179,0,.25);z-index:2147483646;pointer-events:none;opacity:0';
    document.documentElement.append(r,c);});
  const frames=[],caps=[];let on=true,pos={x:640,y:360};const t0=Date.now();
  const loop=(async()=>{let i=0;while(on){const t=Date.now()-t0;let b;try{b=await page.screenshot({type:'jpeg',quality:92});}catch(e){break;}
    const p=path.join(dir,'f'+String(i++).padStart(5,'0')+'.jpg');fs.writeFileSync(p,b);frames.push({t,p});}})();
  const wait=ms=>page.waitForTimeout(ms);
  const cur=(x,y)=>page.evaluate(([x,y])=>{document.getElementById('__vidCur').style.transform='translate('+x+'px,'+y+'px)';},[x,y]);
  const glide=async(x,y,ms=450)=>{const n=Math.max(4,Math.round(ms/40)),a={...pos};for(let i=1;i<=n;i++){const k=i/n,e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2,px=a.x+(x-a.x)*e,py=a.y+(y-a.y)*e;
    await page.mouse.move(px,py);await cur(px,py);await wait(ms/n/2);}pos={x,y};};
  const rip=()=>page.evaluate(([x,y])=>{const r=document.getElementById('__vidRip');r.style.transition='none';r.style.transform='translate('+x+'px,'+y+'px) scale(.5)';r.style.opacity='1';
    requestAnimationFrame(()=>{r.style.transition='transform .45s,opacity .45s';r.style.transform='translate('+x+'px,'+y+'px) scale(1.5)';r.style.opacity='0';});},[pos.x,pos.y]);
  const click=async(x,y,ms)=>{await glide(x,y,ms);await rip();await page.mouse.down();await wait(50);await page.mouse.up();await wait(260);};
  const drag=async(x1,y1,x2,y2,ms=700)=>{await glide(x1,y1);await rip();await page.mouse.down();await wait(80);await glide(x2,y2,ms);await wait(80);await page.mouse.up();await wait(260);};
  // 요소(프레임 안이어도) 가운데의 맨 위 창 좌표
  const at=async(loc,dx=0,dy=0)=>{const b=await loc.boundingBox();if(!b)throw new Error('no box');return [b.x+b.width/2+dx,b.y+b.height/2+dy];};
  const clickOn=async(loc,ms)=>{const [x,y]=await at(loc);await click(x,y,ms);};
  const cap=text=>{if(caps.length)caps[caps.length-1].b=Date.now()-t0;caps.push({a:Date.now()-t0,text});};
  const stop=async()=>{on=false;await loop;const end=Date.now()-t0;if(caps.length)caps[caps.length-1].b=end;return {frames,caps,end};};
  return {wait,glide,click,drag,at,clickOn,cap,stop,type:async(s,d=70)=>{await page.keyboard.type(s,{delay:d});await wait(200);}};
}
// 자막 띠 그림(브라우저 글꼴로) + ffmpeg: 프레임을 target 초에 맞춰 빨리 감고 아래에 자막 띠를 붙인다
export async function build(page,rec,{out,title,target=28,origin}){
  const dir=path.dirname(rec.frames[0].p),speed=Math.max(1,rec.end/1000/target);
  const p2=await page.context().newPage();await p2.setViewportSize({width:W,height:BAR});
  await p2.goto(origin+'/start/install.html');
  const n=rec.caps.length;
  for(let i=0;i<n;i++){await p2.evaluate(([t,i,n,title])=>{document.documentElement.innerHTML='<body style="margin:0;background:#12151B;height:84px;display:flex;align-items:center;gap:16px;padding:0 28px;box-sizing:border-box;font-family:\'Pretendard Variable\',Pretendard,sans-serif;overflow:hidden">'
      +'<span style="flex:none;width:40px;height:40px;border-radius:50%;background:#7C4DFF;color:#fff;font-weight:800;font-size:20px;display:flex;align-items:center;justify-content:center">'+(i+1)+'</span>'
      +'<span style="color:#fff;font-size:27px;font-weight:700;letter-spacing:-.01em;white-space:nowrap">'+t+'</span>'
      +'<span style="margin-left:auto;color:#8B929C;font-size:16px;font-weight:600;white-space:nowrap">'+title+' · '+(i+1)+' / '+n+'</span></body>';},[rec.caps[i].text,i,n,title]);
    await p2.evaluate(()=>document.fonts.ready);await p2.waitForTimeout(150);await p2.screenshot({path:path.join(dir,'cap'+i+'.png')});}
  await p2.close();
  let list='';for(let i=0;i<rec.frames.length;i++){const f=rec.frames[i],nx=i+1<rec.frames.length?rec.frames[i+1].t:rec.end;list+="file '"+f.p+"'\nduration "+(Math.max(1,nx-f.t)/1000/speed).toFixed(4)+'\n';}
  list+="file '"+rec.frames[rec.frames.length-1].p+"'\n";fs.writeFileSync(path.join(dir,'list.txt'),list);
  const args=['-y','-f','concat','-safe','0','-i',path.join(dir,'list.txt')];
  for(let i=0;i<n;i++)args.push('-loop','1','-i',path.join(dir,'cap'+i+'.png'));
  let fc='[0:v]fps=30,pad='+W+':'+(H+BAR)+':0:0:color=0x12151B[b0]';
  for(let i=0;i<n;i++){const c=rec.caps[i];fc+=';[b'+i+']['+(i+1)+":v]overlay=0:"+H+":enable='between(t,"+(c.a/1000/speed).toFixed(3)+','+(c.b/1000/speed+(i===n-1?9:0)).toFixed(3)+")'[b"+(i+1)+']';}
  args.push('-filter_complex',fc,'-map','[b'+n+']','-t',(rec.end/1000/speed).toFixed(3),'-c:v','libx264','-preset','slow','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart','-an',out);
  execFileSync('ffmpeg',args,{stdio:['ignore','ignore','pipe']});
  return {speed,sec:rec.end/1000/speed,frames:rec.frames.length};
}
