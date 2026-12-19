// Regenerate committed thumbnails using the Studio board, with a synthetic
// account. Run after changing formations or the board's rendering defaults.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {startFixture,openApp,root} from '../tests/fixtures/team-app.mjs';
const require=createRequire(import.meta.url);
const practice=require('../studio/community-practices');
const rows=require('../studio/idea-practices.json');
const clubs=process.argv.includes('--practices-only')?[]:require('../studio/club-training/catalog');
const out=path.join(root,'studio/training-thumbs');
fs.mkdirSync(out,{recursive:true});
const fx=await startFixture(),browsers={};
try{
  const {page}=await openApp(fx,'desktop',{browsers});
  await page.evaluate(()=>window.__psShowApp('community'));
  const community=await (await page.waitForSelector('#fComm')).contentFrame();
  await community.click('#prTabField');
  await community.click('#prTabIdeas');
  await community.locator('.idea-practice .field-open').first().click();
  const board=await (await community.waitForSelector('#cvFrame')).contentFrame();
  await board.waitForSelector('body.comm-viewing #commPlayControls button:first-child');
  async function render(key,snap,hl) {
    const data=await board.evaluate(async ({snap,hl})=>{
      loadSnap(snap);
      renderTokens();
      _applyHl(hl);
      const doc=new DOMParser().parseFromString(boardThumbSVG(),'image/svg+xml');
      const svg=doc.documentElement;
      if(svg.nodeName!=='svg'||!svg.querySelector('text'))throw Error('Empty Studio board');
      const [x,y,w,h]=svg.getAttribute('viewBox').split(/\s+/).map(Number);
      const pts=[...snap.drawings[0].pts,...snap.players,...snap.equipment];
      const span=(key,mid)=>2*Math.max(...pts.map(p=>Math.abs(p[key]-mid)));
      const pad=64,fitW=Math.max(span('x',x+w/2)+pad*2,(span('y',y+h/2)+pad*2)*1.6);
      const fitH=fitW/1.6;
      svg.setAttribute('viewBox',[x+(w-fitW)/2,y+(h-fitH)/2,fitW,fitH].join(' '));
      svg.setAttribute('width','1440');svg.setAttribute('height','900');
      const img=new Image();
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=720;canvas.height=450;
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,720,450);
      return canvas.toDataURL('image/webp',.93);
    },{snap,hl});
    if(!data.startsWith('data:image/webp;base64,'))throw Error('WebP export failed for '+key);
    fs.writeFileSync(path.join(out,key+'.webp'),Buffer.from(data.split(',')[1],'base64'));
  }
  for(const row of rows){
    const snap=practice.board(row.board);
    const first=snap.players.find(p=>Math.hypot(p.x+24-snap.ball.x,p.y+25-snap.ball.y)<1);
    await render(row.id,snap,[first.id]);
  }
  for(const club of clubs){
    const drill=require('../studio/club-training/'+club.code+'.json');
    const decision=drill.frames.find(f=>f.hold>=2.4&&f.hl.length>=2);
    const frame=decision||drill.frames[0];
    await render(club.code,frame.snap,frame.hl);
  }
  console.log('Rendered',rows.length+clubs.length,'Studio thumbnails');
}finally{
  for(const browser of Object.values(browsers))await browser.close();
  await fx.close();
}
