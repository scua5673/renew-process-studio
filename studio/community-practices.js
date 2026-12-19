/* Studio practice cards and editable pitch diagrams for Process ideas. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSCommunityPractices = api;
})(typeof window === 'undefined' ? null : window, function() {
  'use strict';

  // The same positions feed both the card and the editable Studio snapshot.
  // Coordinates within a schematic run from 0 to 100 in each direction.
  const colors = {red:'#ff9b82', blue:'#87d7ff', yellow:'#ffe27d'};
  const ink = '#112836';
  const point = ([x,y]) => ({x:185+7.4*x, y:143+4.56*y});
  function board(layout) {
    const players=[], drawings=[];
    const line = (pts,color,lw,dash=false) => drawings.push({
      type:'poly',color,lw,pts,dash,closed:false,fillStyle:'none',op:0.95
    });
    const circle = (layout.lines||[]).includes('circle');
    if (circle) {
      line(Array.from({length:49},(_,i)=>point([50+50*Math.cos(i*Math.PI/24),50+50*Math.sin(i*Math.PI/24)])),'#ffffff',0.6);
    } else {
      line([[0,0],[100,0],[100,100],[0,100],[0,0]].map(point),'#ffffff',0.6);
      for (const zone of layout.lines || []) line(zone.map(point),'#e7fff5',0.4);
    }
    // Studio treats shirt 1 as a goalkeeper. Reserve 6 for the designated pivot.
    for (const team of Object.keys(colors)) for (const xy of layout[team]||[]) {
      const n=players.length+1;
      const num=layout.six===n?6:layout.six&&n===5?layout.six+1:n+1;
      const keeper=(layout.keepers||[]).includes(n);
      players.push({id:100+n,num:String(num),team,pos:keeper?'GK':'',bib:colors[team],...point(xy)});
    }
    const equipment=(layout.equipment||[]).map(([team,x,y],i)=>({
      id:900+i,team,scale:team==='goalH'?1.2:0.85,rot:/goal/.test(team)?(x<=10?90:x>=90?270:y<50?180:0):0,
      color:'#ffda74',...point([x,y])
    }));
    const path = layout.passes.map(point);
    for (let i=1;i<path.length;i++) {
      const a=path[i-1], b=path[i], len=Math.hypot(b.x-a.x,b.y-a.y);
      if (len<48) continue;
      const dx=(b.x-a.x)/len, dy=(b.y-a.y)/len;
      const offset=(n,w=0)=>({x:a.x+n*dx-w*dy,y:a.y+n*dy+w*dx});
      const end=len-26;
      line([offset(22),offset(end)],'#fff6bc',0.75,true);
      line([offset(end-12,8),offset(end),offset(end-12,-8)],'#fff6bc',0.9);
    }
    const ball={x:path[0].x+24,y:path[0].y+25,scale:0.65};
    return {players,equipment,drawings,ball,teamColors:colors,
      teamStrokeC:{red:ink,blue:ink,yellow:ink},teamTxtC:{red:ink,blue:ink,yellow:ink},
      pitchSpec:'grid30',orientation:'h',area:'full',pitchView:'full',pvSide:'own',
      fieldMode:'standard',gridType:'off',label:'num',lines:false,tokenScale:0.76,
      boardLocked:false,pitchN:1,pitchTheme:'grass',grassM:2,tokShape:'shirt',chip3d:false,
      tokV:2,realScale:false,ballStyle:'1970'};
  }

  // At phone size the cue has to survive at ~280px wide. Draw the first
  // decision only, keeping the complete sequence on the editable board.
  function picture(s) {
    const out=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="107 91 896 560">',
      '<defs><linearGradient id="grass" x2="0" y2="1"><stop stop-color="#19384a"/><stop offset="1" stop-color="#111d36"/></linearGradient></defs>',
      '<rect x="107" y="91" width="896" height="560" fill="url(#grass)"/>'];
    const round=Math.round;
    const svgPoints=pts=>pts.map(p=>round(p.x)+','+round(p.y)).join(' ');
    const disc=(x,y,r,fill,stroke='none',width=0)=>out.push(
      '<circle cx="'+round(x)+'" cy="'+round(y)+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>');
    for(let x=107;x<1003;x+=224)out.push('<rect x="'+x+'" y="91" width="112" height="560" fill="white" opacity=".024"/>');
    for(const line of s.drawings){
      if(line.color==='#fff6bc')continue;
      out.push('<polyline fill="none" stroke="#c3dfeb" stroke-width="3" opacity=".75" stroke-linejoin="round" points="'+svgPoints(line.pts)+'"/>');
    }
    for(const e of s.equipment) {
      const goal=/goal/.test(e.team), w=e.team==='goalH'?58:34;
      out.push('<g transform="translate('+round(e.x)+' '+round(e.y)+') rotate('+e.rot+')">');
      if(goal){
        out.push('<rect x="-'+w+'" width="'+2*w+'" height="25" fill="#36526a" stroke="white" stroke-width="5"/>');
        for(let x=9-w;x<w;x+=12)out.push('<path d="M'+x+' 2v21" stroke="#a1bacf" stroke-width="2"/>');
      } else if(e.team==='ladder'||e.team==='hurdle') out.push('<path d="M-30 -14H30V14H-30Z M-10 -14V14 M10 -14V14" fill="none" stroke="#ffdf77" stroke-width="5"/>');
      else if(e.team==='dummy'||e.team==='pole')out.push('<rect x="-8" y="-17" width="16" height="34" rx="7" fill="#ffbf67" stroke="#ffdcae" stroke-width="2"/>');
      else out.push('<path d="M0 -15L14 11H-14Z" fill="#ffa459" stroke="#fff1d0" stroke-width="2"/>');
      out.push('</g>');
    }
    const path=s.drawings.filter(l=>l.dash);
    const start=path[0]?.pts[0]||s.ball;
    const closest=(x,y)=>s.players.reduce((best,p)=>Math.hypot(p.x-x,p.y-y)<Math.hypot(best.x-x,best.y-y)?p:best);
    const carrier=closest(start.x,start.y);
    const radius=s.players.length>13?23:25;
    const accent='#ffed87';
    for(const [i,line] of path.slice(0,2).entries()){
      const [a,b]=line.pts;
      const d=Math.hypot(b.x-a.x,b.y-a.y);
      if(!d)continue;
      const x=(b.x-a.x)/d,y=(b.y-a.y)/d;
      const end=closest(b.x,b.y);
      // Stop before the receiver and leave space for a legible arrowhead.
      const pad=Math.hypot(end.x-b.x,end.y-b.y)<32?9:0;
      const at=(t,w=0)=>({x:b.x-x*(t+pad)-w*y,y:b.y-y*(t+pad)+w*x});
      const color=i?'#d0e9ff':accent;
      if(d<34||i&&Math.hypot(start.x-b.x,start.y-b.y)<55)continue;
      out.push('<polyline fill="none" stroke="'+color+'" stroke-width="'+(i?5:7)+'" '+(i?'stroke-dasharray="12 10" ':'')+'points="'+svgPoints([a,at(16)])+'"/>',
        '<polygon fill="'+color+'" points="'+svgPoints([at(0),at(25,14),at(21),at(25,-14)])+'"/>');
    }
    for(const p of s.players){
      if(p===carrier)disc(p.x,p.y,radius+7,'none',accent,4);
      disc(p.x,p.y+4,radius+2,'#101a30');
      disc(p.x,p.y,radius,p.bib,'#f3f9ff',2);
      out.push('<text x="'+round(p.x)+'" y="'+round(p.y+10)+'" fill="#10182a" text-anchor="middle" font-family="Pretendard, Arial, sans-serif" font-weight="bold" font-size="29">'+p.num+'</text>');
    }
    const x=round(s.ball.x),y=round(s.ball.y);
    disc(x,y,13,'white','#10182a',3);
    out.push('<path d="M'+x+' '+(y-7)+'l7 5-3 8h-8l-3-8z" fill="#10182a"/></svg>');
    return out.join('');
  }

  // Club exercises already have a decision frame. Keep its numbers and bibs.
  function clubPicture(drill) {
    const frame=drill.frames.find(f=>f.hold>=2.4&&f.hl.length>=2);
    const snap=frame.snap;
    const outline=snap.drawings[0].pts;
    const xs=outline.map(p=>p.x),ys=outline.map(p=>p.y);
    const left=Math.min(...xs),top=Math.min(...ys);
    const xy=p=>[100*(p.x-left)/(Math.max(...xs)-left),100*(p.y-top)/(Math.max(...ys)-top)];
    const players=snap.players.filter(p=>!p.coach);
    const passes=frame.hl.map(id=>xy(snap.players.find(p=>p.id===id)));
    const layout={red:players.map(xy),passes,lines:[],
      equipment:(snap.equipment||[]).filter(e=>/goal/.test(e.team)).map(e=>[e.team,...xy(e)])};
    for(const d of snap.drawings.slice(1)){
      const pts=d.pts.map(xy);
      if(d.closed&&pts.length>2)pts.push(pts[0]);
      layout.lines.push(pts);
    }
    const view=board(layout);
    view.players.forEach((p,i)=>{p.num=players[i].num;p.bib=players[i].bib;});
    return picture(view);
  }

  function unique(rows) {
    const ids=new Set(), methods=new Set();
    return rows.filter(r=>{
      const key=r.method.normalize('NFC').replace(/[\s.,·]/g,'');
      if(ids.has(r.id)||methods.has(key))return false;
      ids.add(r.id);
      methods.add(key);
      return true;
    });
  }

  const kinds=['워밍업','패스','론도','점유 게임','공격 전개','전환 게임','미니게임','마무리'];
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  // Separate converging shirts without moving them out of the exercise area.
  function spacePlayers(players) {
    for(let pass=0;pass<8;pass++) {
      for(let i=0;i<players.length;i++)for(let j=0;j<i;j++) {
        const a=players[i],b=players[j],d=distance(a,b);
        if(d>=54)continue;
        const n=(54-d)/2,x=d?(a.x-b.x)/d:1,y=d?(a.y-b.y)/d:0;
        for(const [p,k] of [[a,n],[b,-n]]) {
          p.x=Math.max(185,Math.min(925,p.x+k*x));
          p.y=Math.max(143,Math.min(599,p.y+k*y));
        }
      }
    }
  }

  // Keep the ball on the free side of the receiver, clear of the shirt.
  function touch(p,players,from) {
    let best,score=-Infinity;
    for(let i=0;i<16;i++){
      const a=Math.PI*i/8;
      const b={x:p.x+36*Math.cos(a),y:p.y+36*Math.sin(a),scale:.72};
      const clearance=Math.min(54,...players.filter(q=>q!==p).map(q=>distance(q,b)));
      const room=Math.min(b.x-177,933-b.x,b.y-135,607-b.y);
      const rank=clearance+Math.min(0,room)*3-distance(b,from)*.21;
      if(rank>score){score=rank;best=b;}
    }
    return best;
  }

  // Each beat names a receiver (one-based, red / blue / neutral) or a
  // target point. Moves are absolute positions. Repeating a receiver means
  // carrying the ball. A restart clears the old ball before the next wave.
  function timeline(r) {
    const initial=board(r.board);
    initial.drawings=initial.drawings.filter(d=>d.color!=='#fff6bc');
    const start=point(r.board.passes[0]);
    let owner=initial.players.findIndex(p=>distance(p,start)<1)+1;
    spacePlayers(initial.players);
    initial.ball=touch(initial.players[owner-1],initial.players,point([50,50]));
    const frame=(snap,cap,who)=>({snap,cap,dur:.8,moveSpeed:1,hold:.4,hl:who?[100+who]:[]});
    const frames=[{...frame(initial,'시작 위치',owner),__hold:.4}];
    for(const step of r.motion) {
      let prev=frames[frames.length-1];
      const a=prev.snap;
      if(step.restart) {
        prev.dur=.3;
        prev=frame({...a,ball:null},step.cue,0);
        frames.push(prev);
      }
      const players=a.players.map((p,i)=>step.moves?.[i+1]?{...p,...point(step.moves[i+1])}:{...p});
      spacePlayers(players);
      const id=typeof step.to==='number'?step.to:0;
      const ball=id?touch(players[id-1],players,step.restart?point([50,50]):a.ball):{...point(step.to),scale:.72};
      const stride=Math.max(...players.map((p,i)=>distance(p,a.players[i])));
      const flight=distance(a.ball,ball);
      prev.dur=step.restart ? .3 : Math.round(100*Math.max(.64,stride/168,flight/(id?350:435)))/100;
      if(id && !step.restart && id!==owner && flight>350)prev.curves={ball:{air:1}};
      let drawings=a.drawings;
      if(step.mark){
        const at=point(step.mark);
        const pts=Array.from({length:25},(_,i)=>({
          x:at.x+20*Math.cos(i*Math.PI/12),y:at.y+20*Math.sin(i*Math.PI/12)
        }));
        drawings=drawings.concat({type:'poly',pts,color:players[id-1].bib,lw:3,closed:true,fillStyle:'none',op:1});
      }
      frames.push(frame({...a,drawings,players,ball},step.cue,id));
      owner=id;
    }
    return frames;
  }

  function post(r,tx) {
    const frames=timeline(r), snap=frames[0].snap;
    const phases=tx.subsOfPost(r);
    const gk=(r.board.keepers||[]).length;
    const drill={
      type:'train',name:r.title,focus:tx.focusOfPost(r),snap,frames,animIdx:0,overview:r.purpose,tags:[r.kind],
      ages:r.ages,players:r.players,minutes:r.minutes,space:r.space,
      roster:{field:r.players-gk,gk,rehab:0,out:0},
      gmPhases:phases.ids,gmPhaseNames:phases.names,
      setup:r.setup,method:r.method,playerTask:r.task,
      memoQuick:r.timing,
      coaching:r.question,success:r.success,prog:r.prog
    };
    return {id:r.id,owner_name:'프로세스',localPractice:true,processIdea:true,
      title:r.title,cat:r.cat,thumb:picture(board(r.board)),item:{...drill,trainings:[drill]}};
  }

  // The default vault editor shows two text fields. Include the pitch setup
  // and objective there as well, while keeping structured fields for readers.
  function vaultItem(item) {
    const drill=item.trainings[0];
    const method=['훈련 목적',drill.overview,'','공간과 배치',
      drill.space+' · '+drill.memoQuick,drill.setup,'','훈련 방법',drill.method].join('\n');
    const coaching=[drill.coaching,'','선수 과제',drill.playerTask,'',
      '성공 기준',drill.success,'','응용·발전',drill.prog].join('\n');
    const saved={...drill,method,coaching};
    return {...saved,trainings:[saved]};
  }

  function matches(rows,q,tx,field) {
    const query=q.replace(/(\d)\s*v[s]?\s*(\d)/gi,'$1대$2');
    return rows.filter(r=>field.match(query,[...tx.subsOfPost(r).names,r.title,r.purpose,r.task,r.kind,r.setup,r.method,
      r.question,r.success,r.prog,r.space,r.players+'명',r.minutes+'분',...r.ages]))
      .map(r=>({r,meta:tx.fromCoach({...r,age:r.ages.join(',')},s=>String(s||'').split(','))}));
  }

  function card(o,field,{r,meta}) {
    const {doc,tx}=o;
    const phase=(meta.subs||[]).map(k=>tx.SUBMAP[k].name)[0];
    const entry=field.card(doc,{
      className:'idea-practice',title:r.title,context:field.join([r.kind,phase].filter(Boolean).flatMap(v=>v.split(' · ')).filter((v,i,a)=>a.indexOf(v)===i)),
      author:'프로세스',meta,age:r.ages.join(' · '),minutes:r.minutes,info:r.space,
      summary:r.purpose,alt:r.setup,action:'애니메이션 보기',
      image:()=> 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(picture(board(r.board))),
      badge:host=>tx.badge(host,meta),open:()=>o.openPractice(post(r,tx))
    });
    entry.dataset.practice=r.id;
    return entry;
  }

  return {unique,post,matches,card,clubPicture,board,picture,kinds,vaultItem};
});
