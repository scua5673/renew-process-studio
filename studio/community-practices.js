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
    const path = layout.passes.slice(0,3).map(point);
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
      title:r.title,cat:r.cat,item:{...drill,trainings:[drill]}};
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
      image:()=>thumbnail(r),
      badge:host=>tx.badge(host,meta),open:()=>o.openPractice(post(r,tx))
    });
    entry.dataset.practice=r.id;
    return entry;
  }

  // Use the Studio renderer for both collection covers and the vault.
  // An empty saved thumb lets the vault make it from the editable snapshot.
  function thumbnail(r) { return 'training-thumbs/'+r.id+'.webp'; }

  return {unique,post,matches,card,thumbnail,board,kinds,vaultItem};
});
