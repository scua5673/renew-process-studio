/* Project the stadium skeleton onto the board during playback. The board owns
   time, every route and the editable snapshots. Never attach a rig to a token. */
window.PSBoardRunners=function(api){
  'use strict';
  const win=window,doc=document,model=win.PSMotionModel,match=win.PSMatchMotion,bc=win.PSBroadcast;
  const toggle=doc.createElement('button');
  toggle.id='animRunners';toggle.type='button';toggle.className='btn';
  toggle.textContent='선수 재생';
  toggle.setAttribute('aria-label','선수 동작으로 재생');
  const actors=new Map();
  let preference,automatic=false,plant,film,plan,last,tick,failed=false;
  const wanted=()=>preference??automatic;
  const available=()=>api.editor()&&!api.training()&&!api.broadcast();
  const live=()=>animPlaying||!!win.__animExport;
  function reset(){
    actors.clear();film=plan=last=tick=null;failed=false;
  }
  function paint(){
    toggle.hidden=!available();
    toggle.setAttribute('aria-pressed',String(wanted()));
    toggle.title=wanted()?'기존 선수 알로 재생':'선수의 달리기와 패스 동작으로 재생';
  }
  async function warm(){
    if(!wanted()||!available())return;
    await api.loadSolver();
    if(win.THREE&&!plant)plant=win.PSFootPlant(win.THREE);
  }
  function sync(frames){
    const speed=doc.getElementById('animSpeedSel');
    if(!speed?.parentNode)return;
    if(toggle.nextElementSibling!==speed)speed.before(toggle);
    // A previously authored stop-motion sequence keeps its original presentation.
    automatic=win.PSMatchPace.automatic(frames)&&!win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    paint();
    if(frames?.length>=2&&wanted()&&!plant)warm();
  }
  function movie(frames){film=frames}
  function fail(e){
    if(!failed)console.warn('Player motion unavailable',e?.name||'pose');
    failed=true;tick=null;
  }
  function segment(a,b,curves,m){
    const frames=film||anim.frames,i=win.__animSeg||0;
    const current=frames[i],end=frames[i+1],out=frames[i+2];
    const duration=Math.max(.3,Number(current?.dur)||1);
    const joined=plan&&plan.b===a&&a!==b&&!curves?.sceneCut&&plan.m===m;
    if(!joined)actors.clear();
    // The SVG editor uses the exact quadratic even at a sharp reversal.
    const routes=new Map();
    const dest=new Map(b.players.map(p=>[p.id,p]));
    for(const p of a.players){
      const q=dest.get(p.id)||p;
      routes.set(p.id,u=>_curvePt(p.x,p.y,q.x,q.y,curves?.[p.id],u));
    }
    const next=api.flow()&&end?.snap===b&&out&&!out.cut&&!end.curves?.sceneCut?
      {snap:out.snap,curves:end.curves,duration:Math.max(.3,+end.dur||1),
       pass:bc.kick(b,out.snap,m,end.curves),routes:win.PSMatchStream.routes(frames,i+1,_curvePt)}:null;
    const p=match.plan(joined?plan:null,a,b,curves,duration,m,_curvePt,bc.kick(a,b,m,curves),routes,next,
      x=>({height:api.size(x).height,foot:win._footOf?.(x)}));
    Object.assign(p,{m,begin:p.startTime});
    plant.cues([p]);
    return p;
  }
  function player(p){
    const keeper=api.gk(p),slot=keeper?3:p.team==='red'?2:1;
    let row=actors.get(p.id);
    if(!row||row.slot!==slot){
      const actor=model.rig(win.THREE,slot);
      model.neutral(actor);
      row={slot,keeper,actor,offset:match.seed(p.id),root:new THREE.Group(),pivot:new THREE.Group()};
      row.pivot.add(actor.body);
      actors.set(p.id,row);
    }
    const size=api.size(p);
    row.actor.meters=size.height/100;row.actor.width=size.width;
    row.actor.body.scale.set(size.width,row.actor.meters/1.8,size.width);
    return row;
  }
  function frame(a,b,u,curves){
    tick=null;
    if(!live()||!available())return;
    last=[a,b,u,curves];
    if(!wanted()||failed)return;
    if(!plant){warm();return}
    try{
      const m=mppNow();
      if(!plan||plan.a!==a||plan.b!==b||plan.curves!==curves||plan.m!==m||u<plan.progress){
        plan=segment(a,b,curves,m);
      }
      plan.progress=u;
      const t=plan.begin+u*plan.duration;
      const moves=bc.motion(a,b,Math.max(.00001,Math.min(.99999,u)),curves,{curvePt:_curvePt,mpp:m,foot:win._footOf});
      // A loop with coincident endpoints still has a direction at each step.
      if(moves)for(const [id,track] of plan.paths){
        if(!track.gait||moves[id]?.total)continue;
        const from=track.path(Math.max(0,u-.012)),to=track.path(Math.min(1,u+.012));
        moves[id]={...moves[id],vx:to.x-from.x,vy:to.y-from.y,total:1,run:0,u};
      }
      const active={plan,moves,u,after:0};
      let ball=state.ball;
      const carry=plan.paths.get(plan.carry);
      if(ball&&carry?.drive&&u>0&&u<1){
        const d=match.carrySample(carry.drive,u),c=carry.path(u);
        ball={...ball,x:c.x+m*d.x,y:c.y+m*d.z};
      }
      const ground=ball&&!curves?.ball?.air?{x:ball.x/m,y:.11,z:ball.y/m}:null;
      const seen=new Set();
      for(const p of state.players){
        if(p.img||p.coach)continue;
        const row=player(p);
        seen.add(p.id);
        row.root.position.set(p.x/m,0,p.y/m);
        const dt=row.time==null?1/60:Math.max(0,Math.min(.07,t-row.time));
        if(dt>0){
          win.PSFieldJoints(row,p,active,{},ball,m,dt,t+5,api,ground);
          plant.correct(row,{t,m,plan,ball:ground?ball:null},p.id);
          row.time=t;
          row.pivot.updateMatrixWorld(true);
        }
      }
      for(const id of actors.keys())if(!seen.has(id))actors.delete(id);
      tick={ball,m,players:state.players};
    }catch(e){fail(e)}
  }
  function render(g,p,kind){
    if(!tick||!live()||tick.players!==state.players||api.broadcast())return false;
    // Keep the board's transform on the outer token. Its cache, drag handlers
    // and selection rings all rely on that transform matching the snapshot.
    const local=()=> 'rotate('+(-p.rot||0)+') scale('+(1/(_realTokS(p)||_normTokS(p)||1))+')';
    if(state.ball&&p.id===state.ball.id&&p.team==='ball'&&tick.ball){
      const r=_realScaleOn()?tick.m*.11:Math.min(10*_tokScaleOf(p),tick.m*.52);
      const dx=tick.ball.x-p.x,dy=tick.ball.y-p.y;
      const sign=state.spFlip?-1:1;
      const [x,y]=state.orientation==='v'?[sign*dy,-sign*dx]:[dx,dy];
      const visual=el('g',{transform:local()+' translate('+x+' '+y+') scale('+(r/14)+')'});
      visual.append(...g.childNodes);g.appendChild(visual);
      return true;
    }
    if(kind!=='player'||p.img||p.coach)return false;
    const row=actors.get(p.id);
    if(!row)return false;
    const actor=row.actor,cfg=api.getLook(p,row.slot),kit=win.__kitOf?.(p);
    const solid=cfg.color||playerTeamCol(p);
    const fig=el('g',{'class':'ps-running-body'});
    const vertical=state.orientation==='v',sign=state.spFlip?-1:1;
    const v=new THREE.Vector3(),height=_realScaleOn()?tick.m:Math.max(tick.m,88*_tokScaleOf(p));
    const tilt=doc.body.classList.contains('bc-tilt3d')?.58:.72;
    const cos=Math.cos(tilt),sin=Math.sin(tilt);
    // Yaw is solved in pitch metres, then the projection follows the pitch.
    // The token transform already cancels the portrait rotation for labels.
    function project(node,x,y,z){
      v.set(x,y,z).applyMatrix4(node.matrixWorld);
      const across=vertical?sign*v.z:v.x,away=vertical?-sign*v.x:v.z;
      return [across*84,(away*sin-v.y*cos)*84,away*cos+v.y*sin];
    }
    model.draw({p:actor},fig,{project,kit:solid,shorts:kit?.shorts||'#222941',
      sock:kit?.socks||solid,build:1,skin:['#f8c69d','#d59366','#b56b47','#80432e','#502b20'][cfg.skin],
      boots:['#f04729','#f4f4f1','#152139','#c6f323','#3cbdff'][cfg.boot],
      hair:cfg.hair===1?'#281916':'#141214',clip:'board'});
    fig.setAttribute('transform','scale('+(height/84)+')');
    // Give the jersey a narrow rim on dark pitches without altering team colours.
    {
      const chest=project(actor.torso,0,.44,0),hip=project(actor.hip,0,0,0);
      fig.prepend(el('line',{x1:hip[0],y1:hip[1],x2:chest[0],y2:chest[1],
        'stroke-width':33*actor.width,stroke:'#ffffff99','stroke-linecap':'round'}));
    }
    // The flat board reuses the same token between animation frames. Only
    // the articulated body needs a new pose when the label and kit match.
    const previous=g.querySelector('.ps-running-body');
    if(previous){previous.replaceWith(fig);return true}
    const mark=el('ellipse',{rx:height*.44,ry:height*.19,fill:solid,stroke:'#fff','stroke-width':height*.044,opacity:.74});
    const label=g.querySelector('text');
    const labelSize=Math.max(height*.51,Math.min(24*_tokScaleOf(p),tick.m*1.25));
    const caption=el('g',{transform:'translate(0 '+(height*.32+labelSize*.56)+')'});
    if(label?.textContent){
      const w=(.65+Math.max(1,label.textContent.length)*.66)*labelSize;
      caption.appendChild(el('rect',{x:-w/2,y:-labelSize*.64,width:w,height:labelSize*1.28,rx:labelSize*.4,fill:solid,stroke:'#ffffffaa','stroke-width':.65}));
      const text=el('text',{x:0,y:0,'font-size':labelSize,'font-weight':800,fill:autoTxt(solid),'text-anchor':'middle','dominant-baseline':'central'});
      text.textContent=label.textContent;caption.appendChild(text);
    }
    if(p.name&&win.__nameSize!=='none'){
      const name=el('text',{x:0,y:win.__namePos==='above'?-height*2.35:labelSize*1.37,'font-size':labelSize*.95,'font-weight':700,
        fill:'#fff',stroke:'#131b2c','stroke-width':labelSize*.24,'paint-order':'stroke','text-anchor':'middle'});
      name.textContent=p.name;caption.appendChild(name);
    }
    const visual=el('g',{transform:local()});
    visual.append(mark,fig,caption);
    g.replaceChildren(...g.querySelectorAll('.tok-hit,.tok-lock'),visual);
    return true;
  }
  function token(g,p,kind){
    try{return render(g,p,kind)}catch(e){fail(e);return false}
  }
  toggle.addEventListener('click',async e=>{
    e.stopPropagation();
    preference=!wanted();paint();api.syncFlow();
    if(wanted())await warm();
    if(animPlaying&&last){
      const [a,b]=last;
      frame(...last);
      renderTokens();
      const f=anim.frames.find(frame=>frame.snap===(a===b?a:b));
      if(f)_applyHl(f.hl);
    }
  });
  new MutationObserver(paint).observe(doc.body,{attributes:true,attributeFilter:['class']});
  win.addEventListener('ps-perms-changed',()=>{preference=undefined;reset();paint()});
  return {sync,reset,frame,token,warm,movie,paint,
    get selected(){return wanted()&&available()},
    get active(){return !!tick&&live()&&tick.players===state.players&&!api.broadcast()},
    // Use the kick clock for the board ball, the foot solver and movie samples.
    get contactClock(){return live()&&wanted()&&available()&&!failed}
  };
};
