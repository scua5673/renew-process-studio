/* The editor's roster card creates actual board teams. Keep the import side
   separate from the team number so reloading a group also replaces its overflow. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSTrainingLayout=api;
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  const colors=['#facc15','#38bdf8','#4ade80','#f472b6','#fb923c','#c4b5fd','#5eead4','#fda4af','#e2e8f0','#a3e635'];

  // Dimensions follow makeToken, including the gap between the shirt and name.
  function size(p,view){
    const k=view.nameSize,s=view.scale(p);
    let w=16;
    for(const ch of String(p.name||''))w+=ch.charCodeAt(0)>0x2000?18.5:11.2;
    const width=Math.max(50,(w+5)*k)*s,height=(p.name?60+27*k:50)*s;
    let offset=(height-50*s)/2*(view.above?-1:1);
    if(view.vertical)return {w:height,h:width,dx:view.flip?offset:-offset,dy:0};
    return {w:width,h:height,dx:0,dy:offset};
  }
  function box(p,view){
    const b=size(p,view);
    return {x:p.x+b.dx,y:p.y+b.dy,w:b.w,h:b.h};
  }
  // For an occupied spot, try the closest legal centre next to an existing
  // label or the edge of the assigned pitch area, in both axes.
  function nearest(want,b,area,occupied){
    const borders=occupied.map(t=>({x:t.x,y:t.y,rx:(t.w+b.w)/2+6,ry:(t.h+b.h)/2+6}));
    function axis(name,r,lo,hi,half){
      lo+=half+5;hi-=half+5;
      if(lo>hi)return [];
      const values=new Set([Math.min(hi,Math.max(lo,want[name])),lo,hi]);
      for(const t of borders)for(const x of [t[name]-t[r],t[name]+t[r]])if(x>lo&&x<hi)values.add(x);
      return [...values].sort((x,y)=>Math.abs(x-want[name])-Math.abs(y-want[name]));
    }
    const xs=axis('x','rx',area.l,area.r,b.w/2),ys=axis('y','ry',area.t,area.b,b.h/2);
    let best=null,dist=Infinity;
    for(const x of xs){
      const d=(x-want.x)**2;
      if(d>=dist)break;
      const near=borders.filter(t=>Math.abs(x-t.x)<t.rx-.01);
      for(const y of ys){
        const dd=d+(y-want.y)**2;
        if(dd>=dist)break;
        if(!near.some(t=>Math.abs(y-t.y)<t.ry-.01)){best={x,y};dist=dd;break;}
      }
    }
    return best;
  }
  // Plan a compact group around the drop point without changing the board.
  // A failed fit must leave the selection available for a smaller group.
  function groupAt(tokens,point,view,blockers){
    const {L:l,R:r,T:t,B:b}=view.pitch,area={l,r,t,b};
    const occupied=blockers.map(p=>box(p,view));
    if(view.ball)occupied.push({x:view.ball.x,y:view.ball.y,w:32,h:32});
    const bounds=tokens.map(p=>size(p,view));
    const w=Math.max(...bounds.map(s=>s.w))+14,h=Math.max(...bounds.map(s=>s.h))+14;
    const cols=tokens.length<=3?tokens.length:Math.ceil(Math.sqrt(tokens.length));
    const rows=Math.ceil(tokens.length/cols);
    const centre=(v,lo,hi,span)=>lo+span>hi?(lo+hi)/2:Math.min(hi-span/2,Math.max(lo+span/2,v));
    const x=centre(point.x,l,r,(view.vertical?rows:cols)*w);
    const y=centre(point.y,t,b,(view.vertical?cols:rows)*h);
    const points=[];
    for(const [i,s] of bounds.entries()){
      const row=Math.floor(i/cols),n=Math.min(cols,tokens.length-row*cols);
      const across=i%cols-(n-1)/2,down=row-(rows-1)/2;
      const dx=view.vertical?(view.flip?down:-down):across;
      const dy=view.vertical?(view.flip?-across:across):down;
      const at=nearest({x:x+dx*w,y:y+dy*h},s,area,occupied);
      if(!at)return null;
      occupied.push({...at,w:s.w,h:s.h});
      points.push({x:at.x-s.dx,y:at.y-s.dy});
    }
    return points;
  }
  function place(groups,view,blockers){
    const occupied=blockers.map(p=>box(p,view)),a=view.pitch;
    if(view.ball)occupied.push({x:view.ball.x,y:view.ball.y,w:32,h:32});
    const full={l:a.L,r:a.R,t:a.T,b:a.B};
    const cols=groups.length<=3?groups.length:Math.ceil(Math.sqrt(groups.length));
    const rows=Math.ceil(groups.length/cols),height=a.PH/rows;
    for(const [index,group] of groups.entries()){
      const row=Math.floor(index/cols),col=index%cols;
      const width=a.PW/Math.min(cols,groups.length-row*cols);
      const l=a.L+col*width,t=a.T+row*height,area={l,r:l+width,t,b:t+height};
      const extent=[0,1].map(i=>group.map(item=>item.slot[i]));
      function fraction(i,v){
        const min=Math.min(...extent[i]),max=Math.max(...extent[i]);
        const n=view.byPosition ? v : max===min ? .5 : (v-min)/(max-min);
        return group[0].right?1-n:n;
      }
      const bounds=group.map(item=>size(item.token,view));
      const w=Math.min(width*.29,Math.max(...bounds.map(b=>b.w))/2+width*.045);
      const h=Math.min(height*.23,Math.max(...bounds.map(b=>b.h))/2+height*.045);
      for(const {token:p,slot} of group){
        const want={x:l+w+(width-2*w)*fraction(0,slot[0]),y:t+h+(height-2*h)*fraction(1,slot[1])};
        let fit=false;
        for(const factor of [1,.94,.87,.8,.72,.64,.56,.48,.4,.32,.25]){
          if(factor===1)delete p.scale;else p.scale=factor;
          const b=size(p,view);
          const at=nearest(want,b,area,occupied)||(factor<=.72&&nearest(want,b,full,occupied));
          if(!at)continue;
          p.x=at.x-b.dx;p.y=at.y-b.dy;
          occupied.push(box(p,view));fit=true;break;
        }
        if(!fit)throw Error('겹치지 않게 놓을 공간이 부족합니다. 인원을 나눠 불러와 주세요.');
      }
    }
  }
  function placeYearRows(items,view,blockers){
    const years=new Map();
    for(const item of items){
      const key=item.year==null||item.year===''?Infinity:Number(item.year);
      if(!years.has(key))years.set(key,[]);
      years.get(key).push(item);
    }
    const a=view.pitch, availableWidth=view.vertical?a.PH:a.PW;
    const largest=Math.max(1,...items.map(({token})=>view.vertical?size(token,view).h:size(token,view).w));
    const capacity=Math.max(1,Math.floor(availableWidth/(largest+12)));
    const rows=[];
    for(const [,members] of [...years].sort(([a],[b])=>a-b)){
      for(let i=0;i<members.length;i+=capacity)rows.push(members.slice(i,i+capacity));
    }
    const occupied=blockers.map(p=>box(p,view));
    if(view.ball)occupied.push({x:view.ball.x,y:view.ball.y,w:32,h:32});
    rows.forEach((row,r)=>row.forEach(({token},c)=>{
      const cols=Math.min(capacity,Math.max(...rows.map(line=>line.length)));
      let left=c/cols,right=(c+1)/cols,top=r/rows.length,bottom=(r+1)/rows.length;
      if(view.vertical){
        [left,right,top,bottom]=view.flip?[top,bottom,1-right,1-left]:[1-bottom,1-top,left,right];
      }
      const area={l:a.L+left*a.PW,r:a.L+right*a.PW,t:a.T+top*a.PH,b:a.T+bottom*a.PH};
      const centre={x:(area.l+area.r)/2,y:(area.t+area.b)/2};
      for(const factor of [1,.9,.8,.7,.6,.5,.4,.3,.25]){
        if(factor===1)delete token.scale;else token.scale=factor;
        const b=size(token,view),at=nearest(centre,b,area,occupied);
        if(!at)continue;
        token.x=at.x-b.dx;token.y=at.y-b.dy;occupied.push(box(token,view));return;
      }
      throw Error('겹치지 않게 놓을 공간이 부족합니다. 인원을 나눠 불러와 주세요.');
    }));
  }
  function build(win,players,side,groups,view,nextId){
    const teams=win.PSTeams;
    const owned=p=>!p.coach&&(p.trainingSide||p.team)===side;
    const old=players.filter(owned),keep=players.filter(p=>!owned(p)),used=new Set(keep.filter(p=>!p.coach).map(p=>p.team));
    const free=teams.KEYS.filter(key=>!used.has(key)&&key!==side);
    const bib=key=>colors[teams.no(key)-1];
    // If the other import already occupies this side as overflow, keep its
    // players and coordinates, moving just that team to the next free colour.
    const moved=new Map();
    if(!view.byPosition && used.has(side)){
      const to=free.shift();
      if(!to)throw Error('배치할 빈 팀이 없습니다.');
      for(const p of keep)if(!p.coach&&p.team===side)moved.set(p.id,{team:to,bib:bib(to)});
    }
    const keys=[side,...free];
    if(keys.length<groups.length)throw Error('빈 팀이 부족합니다. 인원을 나눠 불러와 주세요.');
    const byId=new Map(),unused=new Set(old);
    const ready=groups.map((group,i)=>group.map(({p,slot})=>{
      const team=keys[i],token=win.PSTeamLoad.dress({team,...(view.byPosition?{}:{bib:bib(team)}),trainingSide:side,num:p.no||'',pos:p.pos||''},p);
      const same=old.find(o=>unused.has(o)&&o.name===token.name&&String(o.num??'')===String(token.num));
      if(same){token.id=same.id;unused.delete(same);}
      return {token,slot,year:p.year,right:teams.right(team)};
    }));
    if(view.byPosition)placeYearRows(ready.flat(),view,keep);
    else place(ready,view,keep);
    const tokens=ready.flat().map(q=>q.token);
    for(const p of tokens){
      if(p.id==null){const prev=unused.values().next().value;p.id=prev?prev.id:nextId();if(prev)unused.delete(prev);}
      byId.set(p.id,p);
    }
    const replace=p=>moved.has(p.id)?Object.assign({},p,moved.get(p.id)):p;
    const prior=new Map(old.map(p=>[p.id,p]));
    function frames(list,active){
      (list||[]).forEach((frame,i)=>{
        if(i===active||!frame?.snap)return;
        const next=[],seen=new Set();
        for(const q of frame.snap.players||[]){
          const before=prior.get(q.id);
          if(!before){next.push(replace(q));continue;}
          const p=byId.get(q.id);if(!p)continue;
          seen.add(q.id);
          // Preserve a coach's animation path on other scenes.
          const at=q.x!==before.x||q.y!==before.y?{x:q.x,y:q.y}:{};
          next.push(Object.assign({},p,at));
        }
        for(const p of tokens)if(!seen.has(p.id))next.push({...p});
        frame.snap={...frame.snap,players:next};delete frame.thumb;
      });
    }
    return {players:keep.map(replace).concat(tokens),frames};
  }
  return {build,place,box,groupAt};
});
