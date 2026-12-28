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
  // Studio goals are anchored at the mouth, not the centre of the net.
  // The unrotated goal opens downwards. Anchor coordinates stay on the line
  // even when the phone viewer turns the pitch vertically.
  const tools={
    cone:['콘',.87,'#ff9036'],marker:['플랫 마커',.57,'#ffef87'],
    pole:['폴',1.06,'#ffe55d'],dummy:['마네킹',1.14,'#ffd44a'],
    ladder:['사다리',1.26,'#fff18c'],hurdle:['허들',.96,'#ffac64'],
    goalH:['큰 골대'],minigoal:['미니 골대'],ball:['공']
  };
  function equipment(layout,circle) {
    const items=(layout.equipment||[]).concat((layout.markers||[]).map(xy=>['marker',...xy]));
    return items.map(([team,x,y,rot=0],i)=>{
      const token={id:900+i,team,...point([x,y])};
      if(team==='goalH'||team==='minigoal'){
        const big=team==='goalH';
        const angle=circle?Math.round(Math.atan2((x-50)/7.4,(50-y)/4.56)*180/Math.PI)
          :x<=10?-90:x>=90?90:y<50?0:180;
        return {...token,rot:(angle+360)%360,scale:1,anchor:'mouth',
          mouthWidth:big?104:54,mouthDepth:big?33:19};
      }
      const [,scale,color]=tools[team];
      return {...token,rot,scale,color};
    });
  }

  function equipmentList(snap) {
    const counts={ball:1};
    for(const e of snap.equipment)counts[e.team]=(counts[e.team]||0)+1;
    return Object.entries(counts).map(([type,n])=>tools[type][0]+' '+n+'개').join(' · ');
  }

  // Keep spare and simultaneous balls as independent native equipment tokens.
  // An entry is either a player number, a fixed point, or an empty station.
  function stationBalls(snap,stations) {
    if(!stations)return snap;
    const equipment=snap.equipment.filter(e=>e.team!=='ball');
    stations.forEach((to,i)=>{
      if(!to)return;
      const at=typeof to==='number'?touch(snap.players[to-1],snap.players,point([50,50])):point(to);
      equipment.push({...at,team:'ball',id:1100+i,scale:.65});
    });
    return {...snap,equipment};
  }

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
    const path = layout.passes.slice(0,3).map(point);
    if(path[2]&&distance(path[0],path[2])<40)path.pop();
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
    return stationBalls({players,equipment:equipment(layout,circle),drawings,ball,teamColors:colors,
      teamStrokeC:{red:ink,blue:ink,yellow:ink},teamTxtC:{red:ink,blue:ink,yellow:ink},
      pitchSpec:'grid30',orientation:'h',area:'full',pitchView:'full',pvSide:'own',
      fieldMode:'standard',gridType:'off',label:'num',lines:false,tokenScale:0.76,
      boardLocked:false,pitchN:1,pitchTheme:'grass',grassM:2,tokShape:'shirt',chip3d:false,
      tokV:2,realScale:false,ballStyle:'1970'},layout.balls);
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
  function spacePlayers(players,kit) {
    const obstacles=kit.filter(e=>!['ball','goalH','minigoal'].includes(e.team));
    for(let pass=0;pass<12;pass++) {
      for(const p of players)for(const e of obstacles){
        const clearance=e.team==='dummy'?45:e.team==='marker'?34:37;
        const d=distance(p,e);
        if(d>=clearance)continue;
        const angle=d?Math.atan2(p.y-e.y,p.x-e.x):Math.atan2(371-p.y,555-p.x);
        p.x=Math.max(185,Math.min(925,e.x+clearance*Math.cos(angle)));
        p.y=Math.max(143,Math.min(599,e.y+clearance*Math.sin(angle)));
      }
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
  function touch(p,players,from,kit=[]) {
    let best,score=-Infinity;
    for(let i=0;i<16;i++){
      const a=Math.PI*i/8;
      const b={x:p.x+36*Math.cos(a),y:p.y+36*Math.sin(a),scale:.72};
      const clearance=Math.min(54,...players.filter(q=>q!==p).map(q=>distance(q,b)));
      const room=Math.min(b.x-177,933-b.x,b.y-135,607-b.y);
      const gear=Math.min(32,...kit.map(e=>distance(e,b)));
      const rank=clearance+gear+Math.min(0,room)*3-distance(b,from)*.21;
      if(rank>score){score=rank;best=b;}
    }
    return best;
  }

  // A beat ends at a receiver (one-based red / blue / neutral) or a target.
  // A restart is a new ball, never a pass back through the entire exercise.
  function advance(a,step) {
    const players=a.players.map((p,i)=>step.moves?.[i+1]?{...p,...point(step.moves[i+1])}:{...p});
    spacePlayers(players,a.equipment);
    const id=typeof step.to==='number'?step.to:0;
    const ball=id?touch(players[id-1],players,step.restart?point([50,50]):a.ball,a.equipment):{...point(step.to),scale:.72};
    let drawings=a.drawings;
    if(step.lift){
      const at=point(step.lift);
      drawings=drawings.filter(d=>!d.closed||distance(d.pts[0],{x:at.x+20,y:at.y})>1);
    }
    if(step.mark){
      const at=point(step.mark);
      const pts=Array.from({length:25},(_,i)=>({
        x:at.x+20*Math.cos(i*Math.PI/12),y:at.y+20*Math.sin(i*Math.PI/12)
      }));
      drawings=drawings.concat({type:'poly',pts,color:players[id-1].bib,lw:3,closed:true,fillStyle:'none',op:1});
    }
    return stationBalls({...a,drawings,players,ball},step.balls);
  }

  // Preview the next run or pass on the actual editable Studio pitch.
  function preview(snap,to,step,owner) {
    const carry=owner===step.to;
    const from=snap.ball,end=to.ball;
    const dx=end.x-from.x,dy=end.y-from.y,len=distance(from,end);
    if(step.restart||len<48)return snap;
    const at=(n,w=0)=>({x:end.x-(dx*n+dy*w)/len,y:end.y-(dy*n-dx*w)/len});
    const line={type:'poly',color:carry?'#c0f8f9':'#fff6bc',lw:1.3,closed:false,fillStyle:'none',op:.92};
    return {...snap,drawings:snap.drawings.concat(
      {...line,pts:[at(len-17),at(14)]},
      {...line,pts:[at(28,8),at(14),at(28,-8)]}
    )};
  }

  function clock(seconds) {
    const s=Math.floor(seconds);
    return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  }

  function timeline(r) {
    const initial=board(r.board);
    initial.drawings=initial.drawings.filter(d=>d.color!=='#fff6bc');
    const start=point(r.board.passes[0]);
    const first=initial.players.findIndex(p=>distance(p,start)<1)+1;
    const shirt=id=>initial.players[id-1].num+'번';
    spacePlayers(initial.players,initial.equipment);
    initial.ball=touch(initial.players[first-1],initial.players,point([50,50]),initial.equipment);
    const frames=[],hold=1;
    let elapsed=0;
    // Studio uses the departing frame's duration and one shared arrival hold.
    function show(snap,cap,focus,seconds,curves) {
      const prev=frames.at(-1);
      if(prev){
        prev.dur=seconds;
        if(curves)prev.curves=curves;
        elapsed+=hold+seconds;
      }
      frames.push({snap,cap,dur:1,moveSpeed:1,hold,hl:focus.filter(Boolean).map(id=>100+id)});
    }
    function play(a,b,step,owner) {
      const id=typeof step.to==='number'?step.to:0;
      const flight=distance(a.ball,b.ball);
      const stride=Math.max(...b.players.map((p,i)=>distance(p,a.players[i])));
      const seconds=Math.max(1.3,stride/185,flight/(id?335:425));
      const curves=step.restart?{sceneCut:true}:id&&id!==owner&&flight>350?{ball:{air:1}}:null;
      show(b,step.cue,[id||owner],step.restart?1.3:Math.round(100*seconds)/100,curves);
    }
    const snaps=[initial],owners=[first];
    show(initial,'기본 전개 · '+shirt(first)+'부터',[first]);
    frames[0].__hold=hold;
    frames[0].__practice=true;
    for(const step of r.motion){
      const snap=advance(snaps.at(-1),step);
      play(snaps.at(-1),snap,step,owners.at(-1));
      snaps.push(snap);
      owners.push(typeof step.to==='number'?step.to:0);
    }

    const lesson=r.lesson;
    if(!lesson)return {frames};
    const {at,focus,ask,read,change,actions,reset}=lesson;
    // Rewind to the five actions around the decision. Reuse the exact
    // positions so that the passing lanes and numbers match the first run.
    const begin=Math.max(0,Math.min(at-2,r.motion.length-5));
    const replay=clock(elapsed+hold);
    show(snaps[begin],'다시 보기 · '+focus.map(shirt).join(' '),focus,1.8,{sceneCut:true});
    for(let i=begin;i<=begin+5;i++){
      if(i===at){
        show(snaps[i],ask,focus,2.4);
        show(snaps[i],read,focus,2.2);
      }
      if(i===begin+5)break;
      const step=r.motion[i],a=snaps[i],b=snaps[i+1],from=owners[i],to=owners[i+1];
      const route=step.restart?'새 공 · '+shirt(to)+' 출발':
        !to?shirt(from)+' · 슛 방향 확인':
        from!==to&&a.players[from-1].team!==b.players[to-1].team?shirt(to)+' · 가로챌 위치 확인':
        from===to?shirt(to)+' · 이동할 공간 확인':
        shirt(from)+' → '+shirt(to)+' · 패스 길 확인';
      show(preview(a,b,step,from),route,step.restart?[to]:from===to?[from]:[from,to],1.6);
      play(a,b,step,from);
    }

    const next=clock(elapsed+hold);
    let a=snaps[at],owner=owners[at];
    show(a,change,focus,2.2,{sceneCut:true});
    for(const step of actions){
      if(step.launch){
        const runner=a.players[step.to-1];
        a={...a,ball:touch(runner,a.players,point([50,50]),a.equipment)};
        show(a,shirt(step.to)+' · 출발',[step.to],.6,{sceneCut:true});
        owner=step.to;
      }
      const b=advance(a,step);
      play(a,b,step,owner);
      a=b;
      owner=typeof step.to==='number'?step.to:0;
    }
    show(a,reset,[],2.2);
    const guide=[
      '0:00  기본 전개 · '+shirt(first)+'부터 시작',
      replay+'  다시 보기 · '+ask+' '+read,
      next+'  응용 · '+change,
      '다음 차례 · '+reset
    ].join('\n');
    return {frames,guide,duration:clock(elapsed+hold)};
  }

  function post(r,tx) {
    const {frames,guide,duration}=timeline(r), snap=frames[0].snap;
    const phases=tx.subsOfPost(r);
    const gk=(r.board.keepers||[]).length;
    const drill={
      type:'train',name:r.title,focus:tx.focusOfPost(r),snap,frames,animIdx:0,overview:r.purpose,tags:[r.kind],
      ages:r.ages,players:r.players,minutes:r.minutes,space:r.space,
      roster:{field:r.players-gk,gk,rehab:0,out:0},
      gmPhases:phases.ids,gmPhaseNames:phases.names,
      setup:r.setup,method:r.method,playerTask:r.task,
      playbackGuide:guide,playbackDuration:duration,equipmentList:equipmentList(snap),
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
      drill.space+' · '+drill.memoQuick,drill.setup,'','준비물',drill.equipmentList,'','훈련 방법',drill.method,
      ...(drill.playbackGuide?['','작전판 따라 보기 · '+drill.playbackDuration,drill.playbackGuide]:[])].join('\n');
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
      className:'idea-practice',courseKey:r.id,courseLabel:r.kind,title:r.title,context:field.join([r.kind,phase].filter(Boolean).flatMap(v=>v.split(' · ')).filter((v,i,a)=>a.indexOf(v)===i)),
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
