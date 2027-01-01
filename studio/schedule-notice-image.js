/* One local PNG for preview, file sharing, clipboard and download. Only public event fields reach the canvas. */
(function () {
  'use strict';
  const width = 1080, paper = '#ffffff', ink = '#101c30', muted = '#526277';
  const font = (size, weight) => weight+' '+size+'px "Pretendard Variable", "Apple SD Gothic Neo", sans-serif';
  const days = ['월','화','수','목','금','토','일'];
  function mix(a,b,t) {
    const ch = (color,i) => parseInt(color.slice(i,i+2),16);
    return '#'+[1,3,5].map(i=>Math.round(ch(a,i)*(1-t)+ch(b,i)*t).toString(16).padStart(2,'0')).join('');
  }
  function luminance(hex) {
    return [0.2126,0.7152,0.0722].reduce((sum,weight,i)=>{
      const x=parseInt(hex.slice(i*2+1,i*2+3),16)/255;
      return sum+weight*(x<=0.04045?x/12.92:Math.pow((x+0.055)/1.055,2.4));
    },0);
  }
  function palette(color) {
    const base = /^#[a-f0-9]{6}$/i.test(color) ? color : '#193a68';
    const on = luminance(base)>.18?'#060e1c':paper;
    let accent = base;
    while(luminance(accent)>.14) accent=mix(accent,ink,.14);
    return {base,on,accent,soft:mix(base,paper,.91)};
  }
  function period(start,end) {
    const short = date => date.slice(5).replace('-','.');
    return short(start)+' – '+short(end);
  }
  function pitch(c,h,on) {
    c.save();
    c.beginPath();c.rect(0,0,width,h);c.clip();
    c.translate(width-68,h/2);c.rotate(-.34);
    c.globalAlpha=.055;c.fillStyle=on;
    for(let x=-365;x<180;x+=120)c.fillRect(x,-360,60,720);
    c.globalAlpha=.23;c.strokeStyle=on;c.lineWidth=4;
    c.strokeRect(-338,-294,920,588);
    c.strokeRect(-338,-176,144,352);
    c.strokeRect(-338,-80,48,160);
    c.beginPath();c.arc(-242,0,80,-.926,.926);c.stroke();
    c.beginPath();c.arc(-242,0,5,0,2*Math.PI);c.fill();
    c.beginPath();c.arc(122,0,80,0,2*Math.PI);c.stroke();
    c.beginPath();c.moveTo(122,-294);c.lineTo(122,294);c.stroke();
    c.restore();
  }
  async function logo(src) {
    if(!src || !/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+=*$/i.test(src))return null;
    const img=new Image();
    img.src=src;
    try{ await img.decode();return img.naturalWidth?img:null; }
    catch{ return null; }
  }
  // Choose a dark backing for a white crest on a transparent field.
  function logoPaper(img) {
    const test=document.createElement('canvas');
    test.width=test.height=32;
    const c=test.getContext('2d',{willReadFrequently:true});
    c.drawImage(img,0,0,32,32);
    const pixels=c.getImageData(0,0,32,32).data;
    let count=0,bright=0;
    for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>100){
      count++;
      if(Math.min(pixels[i],pixels[i+1],pixels[i+2])>215)bright++;
    }
    return count && bright/count>.7 ? ink : paper;
  }
  async function render(model,brand,places) {
    const {start,end,scope,days:week}=model;
    const {base,on,accent,soft}=palette(brand.color);
    const canvas=document.createElement('canvas');
    canvas.width=width;
    const c=canvas.getContext('2d');
    const letters=[brand.name,scope,days.join(''),'주간 일정','시간 미정','일정 없음','0123456789–.'].join('')+
      week.flatMap(d=>d.events.map(e=>e.title+e.audience+(places?e.place:''))).join('');
    if(letters.length>6000)throw new RangeError('notice capacity');
    const fontReady=document.fonts?.load(font(42,700),letters).catch(()=>null);
    const [emblem]=await Promise.all([logo(brand.emblem),fontReady]);
    function draw(text,x,y,size,weight,color,max) {
      c.fillStyle=color;c.font=font(size,weight);
      c.fillText(text,x,y,max||width);
    }
    function wrap(text,limit,size,weight) {
      if(!text)return [];
      c.font=font(size,weight);
      const lines=[];
      let line='';
      for(const part of text.split(/(\s+)/)){
        if(line&&c.measureText(line+part).width>limit){lines.push(line.trim());line='';}
        for(const ch of part){
          if(c.measureText(line+ch).width>limit){lines.push(line.trim());line='';}
          if(line||ch.trim())line+=ch;
        }
      }
      if(line)lines.push(line.trim());
      return lines;
    }
    const clubLines=wrap(brand.name,emblem?790:950,52,800);
    const scopeLines=wrap(scope==='전체'?'':scope,954,34,650);
    const header=330+Math.max(0,clubLines.length-1)*60+scopeLines.length*46;
    const rows=week.map(day=>{
      const events=day.events.map(event=>{
        const detail=[event.audience,places&&event.place].filter(Boolean).join('  ·  ');
        const titles=wrap(event.title,580,44,750),meta=wrap(detail,580,36,550);
        return {...event,titles,meta,height:titles.length*54+meta.length*46};
      });
      const inner=events.reduce((acc,event)=>acc+event.height,0)+Math.max(0,events.length-1)*40;
      return {events,height:Math.max(142,inner+48),inner,date:day.date};
    });
    const height=header+rows.reduce((sum,row)=>sum+row.height,0)+20;
    if(height>8192)throw new RangeError('notice capacity');
    canvas.height=height;
    c.textBaseline='middle';
    c.fillStyle=paper;c.fillRect(0,0,width,height);
    c.fillStyle=base;c.fillRect(0,0,width,header);
    pitch(c,header,on);
    const left=emblem?207:58;
    if(emblem){
      c.fillStyle=logoPaper(emblem);
      c.beginPath();c.arc(118,104,64,0,Math.PI*2);c.fill();
      const scale=104/Math.max(emblem.naturalWidth,emblem.naturalHeight);
      const w=emblem.naturalWidth*scale,h=emblem.naturalHeight*scale;
      c.drawImage(emblem,118-w/2,104-h/2,w,h);
    }
    const years=[...new Set([start.slice(0,4),end.slice(0,4)])].join(' – ');
    draw(years+'    /    주간 일정',left,75,33,650,on);
    clubLines.forEach((line,i)=>draw(line,left,133+i*60,52,800,on));
    const dateY=header-78-scopeLines.length*46;
    draw(period(start,end),54,dateY,96,850,on,964);
    scopeLines.forEach((line,i)=>draw(line,58,dateY+76+i*46,34,650,on));
    let top=header;
    rows.forEach(({events,height,inner,date},i)=>{
      const match=events.some(e=>e.kind==='match');
      const middle=top+height/2;
      if(match){
        c.fillStyle=soft;c.fillRect(0,top,width,height);
        c.fillStyle=base;c.fillRect(0,top,13,height);
      }
      if(i){ c.fillStyle='#dee4ed';c.fillRect(52,top,976,2); }
      const tone=match?accent:ink;
      draw(date.slice(8),54,middle,56,800,tone);
      draw(days[i],139,middle,37,700,match?accent:muted);
      c.fillStyle=match?mix(accent,paper,.72):'#dfe5ec';c.fillRect(213,middle-27,3,54);
      if(!events.length)draw('일정 없음',256,middle,39,550,muted);
      let y=middle-inner/2;
      events.forEach((e,index)=>{
        if(index){c.fillStyle='#dee4ed';c.fillRect(256,y-20,770,2);}
        const off=e.kind==='off',color=e.kind==='match'?accent:off?muted:ink;
        const x=off?256:445;
        if(!off)draw(e.time||'시간 미정',256,y+27,e.time?46:33,e.time?750:550,e.time?accent:muted,174);
        e.titles.forEach(line=>{draw(line,x,y+27,44,750,color);y+=54;});
        e.meta.forEach(line=>{draw(line,x,y+23,36,550,muted);y+=46;});
        y+=40;
      });
      top+=height;
    });
    c.fillStyle=base;c.fillRect(0,top,width,20);
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNG')),'image/png'));
    canvas.width=canvas.height=1;
    return {blob,hasLogo:!!emblem};
  }
  window.PSWeeklyNoticeImage={render};
})();
