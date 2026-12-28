/* Shared, deterministic joint and ball solver. Board and camera viewer use the same clips, units and timing. */
(function(root){
'use strict';
// Each clip has one primary contact at t=0. Render times are independent of playback order.
const groups=[],clips=[];
function family(side,name,kind,entries,opts={}){
 const g={side,name,kind,clips:[]};groups.push(g);
 for(const item of entries.split('|')){
  const [key,title]=item.split(' ');
  const c={group:g,id:key,name:title.replaceAll('_',' '),kind,duration:3.6,peak:1.6,owner:side?3:0,...opts};
  if(key==='circle')Object.assign(c,{kind:'drill',duration:16,peak:4});
  if(key==='corner'||key==='free'||key==='long'||key==='gkick')Object.assign(c,{duration:4.75,peak:1.45});
  if(key==='penalty'||key==='free'||key==='kickoff')c.kind=key==='kickoff'?'pass':'shot';
  if(key==='gkick')c.owner=3;
  g.clips.push(c);clips.push(c)
 }
}
family(0,'패스','pass','circle 4인_패스|inside 인사이드|outside 아웃사이드|through 스루패스|long 롱패스|heel 힐패스|wall 원투패스|cross 크로스');
family(0,'컨트롤','trap','sole 발바닥_트랩|instep 발등_트랩|inner 인사이드_트랩|outer 아웃사이드_트랩|thigh 허벅지_트랩|chest 가슴_트랩|soft 헤딩_트랩|half 하프턴');
family(0,'드리블','skill','carry 직선_돌파|cut 인사이드_컷|chop 아웃사이드_컷|scissor 스텝오버|drag 드래그백|roulette 마르세유_턴|feint 바디_페인트|shield 볼_키핑');
family(0,'슈팅','shot','drive 강한_슈팅|finesse 감아차기|chip 칩슛|toe 토킥|ground 낮은_슈팅|first 원터치_슈팅|fake 슛_페이크|round 일대일_돌파');
family(0,'공중볼','air','head 점프_헤딩|dhead 다이빙_헤딩|backhead 백헤딩|clear 헤딩_클리어|volley 발리슛|halfvolley 하프발리|sidevolley 시저스킥|bicycle 오버헤드킥',{peak:1.65,duration:3.85});
family(0,'수비','defence','press 전방_압박|jockey 지연_수비|poke 스탠딩_태클|slide 슬라이딩_태클|block 슈팅_블록|intercept 패스_차단|duel 어깨_경합|cover 커버링',{owner:2});
family(0,'움직임','run','walk 걷기|jog 조깅|sprint 전력_질주|back 백페달|shuffle 사이드_스텝|overlap 오버래핑|check 체크_인·아웃|break 침투_후_감속',{owner:1,peak:1.85,duration:3.9});
family(0,'세트피스','set','kickoff 킥오프|free 프리킥|penalty 페널티킥|corner 코너킥|throwin 스로인|gkick 골킥');
family(1,'캐칭','save','basket 가슴_캐칭|scoop 땅볼_캐칭|face 얼굴_높이_캐칭|high 하이볼_캐칭|claim 크로스_캐칭|punch 양손_펀칭|fist 한손_펀칭|bounce 바운드_처리',{peak:1.92,duration:4});
family(1,'다이빙','save','collapse 옆으로_눕기|diveLow 낮은_다이빙|diveMid 중단_다이빙|diveHigh 높은_다이빙|parry 손바닥_쳐내기|tip 손끝_넘기기|double 두_번째_선방|extend 한손_뻗기',{peak:1.92,duration:4.35});
family(1,'일대일','save','setstep 준비_스텝|rush 전진_압박|smother 발밑_덮기|spread 스프레드|kblock K자_블록|leg 발로_선방|sweep 스위퍼_클리어|recover 뒤로_복귀',{peak:1.92,duration:4.35});
family(1,'배급','distribute','roll 볼_굴리기|sling 사이드_스로|over 오버암_스로|punt 펀트킥|drop 드롭킥|halfPunt 사이드_발리킥|short 짧은_빌드업|switch 반대편_전환',{duration:4.35,peak:1.5});
const blank={id:'create',name:'자유 제작',group:{side:0,name:'내 동작',clips:[]},kind:'freeform',peak:3,duration:6,owner:0};
blank.group.clips.push(blank);
const byId=k=>k===blank.id?blank:clips.find(c=>c.id===k);

function create(T,ctx){
 const {players,state,ball,tracks,id,num,neutral}=ctx;
 const radius=.69/(2*Math.PI),pitchSize={length:105};
 const shadow=()=>Object.assign(new T.Group(),{material:{}});
 const {shadows=players.map(shadow),ballShadow=shadow(),selected=new T.Group(),route=()=>{},pathGuide={}}=ctx;
 let active,phase;
const PI=Math.PI,tau=PI*2,R=PI/180,sin=Math.sin,cos=Math.cos,sq=Math.sqrt;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,mod=(n,l)=>((n%l)+l)%l;
const smooth=t=>clamp(t)**2*(3-2*clamp(t)),ease=(a,b,v)=>smooth((v-a)/(b-a)),wrap=a=>mod(a+PI,tau)-PI,turn=(a,b,t)=>a+wrap(b-a)*t;
const v3=(...a)=>new T.Vector3(...a),color=s=>new T.Color(s);
const angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const home=[[-1.1,3.1],[4.56,.55],[1.1,-3.1],[-4.56,-.55]];
const seconds=()=>state.touch?1.15:2;
const order=()=>state.sequence?[0,2,1,3]:[0,1,2,3];
function who(k){return order()[mod(state.reverse?-k:k,4)]}
function spot(k){
 const i=who(k),[x,z]=home[i],s=mod(k,8)<4?1:-1;
 const offset=[0,.81,1.32,1.85][state.pace]*s;
 return v3(x+(i%2?0:offset*(i===0?-1:1)),0,z+(i%2?offset*(i===1?1:-1):0))
}
function facing(k){
 const pos=spot(k),out=angle(pos,spot(k+1)),incoming=angle(pos,spot(k-1));
 return {out, incoming,hit:turn(out,incoming,state.touch?.28:.065)}
}
function contact(k,inbound=false){
 const p=spot(k),f=facing(k),a=inbound&&!state.touch?f.incoming:f.hit;
 const rig=players[who(k)],lateral=(state.foot?1:-1)*.145*rig.width;
 const forward=.304*rig.width+radius;
 return p.add(v3(forward*sin(a)+lateral*cos(a),radius,forward*cos(a)-lateral*sin(a)))
}
const flightTime=()=>state.touch?1:.56;
const kickSide=()=>state.foot?1:-1;
function pass(k,u){
 const a=contact(k),b=contact(k+1,true),c=contact(k+1),span=flightTime(),t=clamp(u/span);
 const d=t*(1+(state.loft?.026:.19)*(1-t));
 const pos=a.clone().lerp(b,d);
 if(state.loft){
   if(t<=.81)pos.y+=4*(t/.81)*(1-t/.81)*1.03;
   else {const f=(t-.81)/.19;pos.y+=4*f*(1-f)*.066}
 }else pos.y+=.025*Math.max(0,sin(t*PI*5))*(1-t);
 if(!state.touch&&u>span){
   const f=ease(span,.959,u),pivot=spot(k+1),rot=turn(angle(pivot,b),angle(pivot,c),f);
 const distance=mix(Math.hypot(b.x-pivot.x,b.z-pivot.z),Math.hypot(c.x-pivot.x,c.z-pivot.z),f)-.077*sin(PI*f);
   pos.set(pivot.x+sin(rot)*distance,radius,pivot.z+cos(rot)*distance)
 }
 ball.position.copy(pos);
 const axis=v3(b.z-a.z,0,a.x-b.x).normalize();
 ball.quaternion.setFromAxisAngle(axis,d*tau*Math.round(a.distanceTo(b)/(tau*radius))*(state.loft?-1:1));
 ballShadow.position.set(pos.x,.01,pos.z);ballShadow.material.opacity=.84/(1+4*(pos.y-radius));ballShadow.scale.setScalar(1+(pos.y-radius)*.92);
 if(u<span)route(a,b);else route(c,contact(k+2,true));
 const i=u<span?k:k+1;
 if(id){id('from').textContent=num[who(i)];id('to').textContent=num[who(i+1)];
 id('action').textContent=u>=span?'볼 컨트롤':state.loft?'로빙 패스':state.touch?'원터치' :'패스'}
}
function pose(p,k,u){
 const i=p.i,elapsed=mod(k-order().indexOf(i)*(state.reverse?-1:1),4)+u;
 const start=k-Math.floor(elapsed),a=spot(start),b=spot(start+4);
 const span=[1,1.42,1.04,.74][state.pace]/seconds();
 const t=clamp((elapsed-.14)/span),f=smooth(t),energy=state.pace?Math.pow(sin(PI*t),.55):0;
 const pos=a.clone().lerp(b,f);
 const {body,hip,torso,head,legs,arms}=p;
 const ballDir=angle(pos,ball.position);
 const ready=facing(start+4),hit=facing(start).hit;
 const middle=angle(pos,v3()),run=angle(a,b);
 const receiveAt=3+flightTime(),wait=turn(middle,ballDir,.48);
 const runYaw=state.pace?run:wait;
 let yaw=turn(hit,runYaw,ease(.05,.16+span*.2,elapsed));
 yaw=turn(yaw,wait,ease(.14+span*.75,.35+span,elapsed));
 yaw=turn(yaw,ready.incoming,ease(2.79,Math.min(3.45,receiveAt-.09),elapsed));
 yaw=turn(yaw,ready.hit,ease(state.touch?3.55:receiveAt,3.975,elapsed));
 const sTime=(elapsed>2?elapsed-4:elapsed)*seconds();
 const pulse=(x,c,r)=>ease(r,0,Math.abs(x-c));
 const wind=pulse(sTime,-.135,.125),strike=pulse(sTime,.075,.221),kick=pulse(sTime,0,.255);
 const trap=state.touch?0:pulse(elapsed,receiveAt,.16),follow=state.touch?0:pulse(elapsed,receiveAt+.15,.17);
 const active=kickSide(),pace=state.pace;
 const speed=[0,.4,.77,1][pace]*energy,steps=[0,1.5,2,2.5][pace];
 const gait=tau*steps*f,breath=sin((elapsed+i*.6)*PI);
 body.position.copy(pos);body.rotation.set(0,yaw,0);
 hip.position.set(.021*breath*(1-speed)-active*.042*kick,.913+.007*breath-.033*kick-.022*trap+energy*(-.04-.036*cos(gait*2)),0);
 hip.rotation.set(0,energy*.096*cos(gait),.015*breath);
 torso.rotation.set(.119+.166*speed+.052*wind+.025*breath,.055*breath-.192*energy*cos(gait)+active*(.26*strike-.16*wind),active*.11*kick-.031*breath);
 head.rotation.set(.115-.13*speed+.087*trap+.046*breath,clamp(wrap(ballDir-yaw),-.9,.9)*(.8-.34*kick)-torso.rotation.y*.64,-.021*breath);
 for(const {s,thigh,shin,foot} of legs){
   // Foot plants, recovers, then swings through the ball on contact.
   const step=mod(steps*f+(s>0?.5:0),1),swing=clamp((step-.5)*2),lift=sin(swing*PI);
   const stride=[0,.255,.337,.385][pace];
   let z=mix(s*.065,stride*(step<=.5?1-step*4:2*smooth(swing)-1),energy),height=energy*lift*(.085+.186*speed);
   let toe=.58*lift*speed,open=s*.13;
   if(s===active){
     z=mix(z,-.34,wind);z=mix(z,.223+clamp(sTime*3)*.226,strike);z=mix(z,.13,trap);z+=.053*follow;
     const ankleHeight=radius/body.scale.y;
     height+=.19*wind+(.086+clamp(ankleHeight-.11,-.025,.15))*strike+(.04+clamp(ankleHeight-.11,-.025,.15))*trap+.025*follow;
     toe+=.82*wind-.28*strike-.12*trap;open+=s*(.29*kick+.22*trap)
   }else{z=mix(z,.018,kick);open+=s*.18*kick}
   const spread=.10-.069*energy+.028*kick;
   const down=(hip.position.y-.086-height)/cos(spread);
   const bend=2*Math.acos(clamp(Math.hypot(down,z)/.876));
   const thighX=-Math.atan2(z,down)-.5*bend;
   thigh.rotation.order='ZXY';thigh.rotation.set(thighX,0,s*spread);
   shin.rotation.x=bend;foot.rotation.set(-thighX-bend+toe,open,-s*spread)
 }
 for(const {s,upper,fore} of arms){
   const wave=s*cos(gait)*energy;
   upper.rotation.set(.047+wave*(.32+speed*.59)+(s===active?.44:-.32)*(strike-wind)+.085*s*breath,.02*s,s*(.185+.11*speed+.47*kick+.21*trap+.042*breath));
   fore.rotation.x=-.33-.93*speed-.28*kick+.097*s*breath;
   fore.rotation.z=-s*(.097+.26*speed)
 }
 shadows[i].position.set(pos.x,.008,pos.z);shadows[i].rotation.order='YXZ';shadows[i].rotation.y=yaw;
 shadows[i].material.opacity=.62-.18*speed;
 if(i===state.player)selected.position.copy(pos)
}
function frame(){
 const k=Math.floor(phase),u=phase-k;pass(k,u);
 for(const p of players)pose(p,k,u)
}
const drill=()=>active.kind==='drill';
const duration=()=>drill()?seconds()*8:active.duration;
const msTime=()=>phase/8*duration();
const goalZ=-pitchSize.length/2;
const camInfo={center:v3(),width:6,depth:4,azimuth:0};
const match=(...ids)=>ids.includes(active.id);
const reactions=['','basket','diveLow','diveMid','diveHigh','parry','tip'];
const canReact=()=>['air','shot'].includes(active.kind)&&active.id!=='clear';
const paired=()=>canReact()&&state.reaction!==0;
const shotDuration=()=>match('free')?1.07:match('clear')?1.78:match('chip')?1.19:match('penalty')?.52:.62;
const V=(x,z,y=0)=>v3(x,y,z),atGoal=(x,z,y=0)=>V(x,z+goalZ,y);
const windowed=(t,l,c,r)=>ease(l,c,t)*(1-ease(c,r,t));
const peak=(t,c,r)=>ease(r,0,Math.abs(t-c));
const groundPt=p=>p.clone().setY(radius);
const interpolate=(a,b,f)=>a.clone().lerp(b,clamp(f));
const path=(a,b,t,lift=0,bend=0)=>{
 const f=clamp(t),p=interpolate(a,b,f),h=4*f*(1-f);
 const heading=angle(a,b);p.x+=cos(heading)*bend*h;p.z-=sin(heading)*bend*h;p.y=Math.max(radius,p.y+lift*h);return p
};
function trace(t,knots){
 let j=1;while(j<knots.length-1&&knots[j][0]<t)j++;
 const a=knots[j-1],b=knots[j];return interpolate(a[1],b[1],ease(a[0],b[0],t))
}
function target(c,w,h,az=0){camInfo.center.copy(c);camInfo.width=w;camInfo.depth=h;camInfo.azimuth=az}
function arm(p,s,rx,rz,bend=0,ry=0){
 const a=p.arms[+(s>0)];a.upper.rotation.set(rx,ry,s*rz,'XYZ');a.fore.rotation.set(-bend,0,0,'XYZ')
}
function leg(p,s,rx,flex,spread=.09,toe=0,open=.09){
 const l=p.legs[+(s>0)];l.thigh.rotation.set(rx,0,s*spread,'ZXY');l.shin.rotation.set(flex,0,0);
 l.foot.rotation.set(toe-rx-flex,s*open,-s*spread)
}
function stepIK(p,s,z,up=0,spread=.09,toe=0,open=.09){
 const dy=Math.max(.02,(p.hip.position.y-.087-up)/cos(spread));
 const knee=2*Math.acos(clamp(Math.hypot(dy,z)/.876));
 leg(p,s,-Math.atan2(z,dy)-knee*.5,knee,spread,toe,open)
}
function place(i,pos,yaw,t,power=0,travel=0,crouch=0){
 const p=players[i],gait=travel/Math.max(.72,p.width*1.37)*tau,breath=sin(t*3.6+i*2.1);
 neutral(p);p.body.position.copy(pos);p.body.rotation.set(0,yaw,0,'YXZ');
 p.hip.position.set(.009*breath,.92+.006*breath-.28*crouch-power*(.038+.034*cos(gait*2)),0);
 p.hip.rotation.y=.105*power*cos(gait);
 p.torso.rotation.set(.11+.22*power+.28*crouch,-.19*power*cos(gait),.01*breath);
 p.head.rotation.set(.12-.16*power-.28*crouch,.08*breath,0);
 for(const s of [-1,1]){
  const u=mod(gait/tau+(s===1?.5:0),1),swing=clamp(2*u-1),w=sin(PI*swing);
  const z=.048*s*(1-power)+power*.36*(u<=.5?1-4*u:2*smooth(swing)-1);
  stepIK(p,s,z,.255*w*power,.105-.07*power+.16*crouch,.57*w*power);
  arm(p,s,.06+power*.83*s*cos(gait),.16+.07*power+.22*crouch,.37+.93*power+.26*crouch)
 }
 return p
}
function move(i,a,b,t,t0,t1,yaw=null){
 const f=ease(t0,t1,t),dist=a.distanceTo(b);
 const p=place(i,interpolate(a,b,f),yaw??angle(a,b),t,Math.min(1,dist/(t1-t0)*.36)*sin(PI*f)**.45,dist*f);
 return p
}
function waitAt(i,where,watch,t){return place(i,where,angle(where,watch),t,0,0,.08+.025*cos(t*3+i))}
function kick(p,t,mode='drive'){
 const wind=peak(t,-.16,.148),hit=windowed(t,-.113,.084,.397),swing=windowed(t,-.36,.012,.52);
 const lift=({heel:.3,chip:.26,inside:.17,short:.1,toe:.08,ground:.13,volley:.73,halfvolley:.31,sidevolley:.8,punt:.65,drop:.25,halfPunt:.74})[mode]??.43;
 const cut=['outside','switch','cross','finesse','inside'].includes(mode),reverse=mode==='heel';
 if(swing<=0&&wind<=0)return;
 p.hip.position.y-=.05*swing;
 p.torso.rotation.x+=.13*wind-(lift>.5?.34:.088)*hit;
 p.torso.rotation.y+=.43*wind-.45*hit;
 p.torso.rotation.z-=.22*swing;
 stepIK(p,1,.018,0,.1,0,.23);
 const high=['volley','halfvolley','sidevolley','punt','drop','halfPunt'].includes(mode);
 const swingThrough=ease(0,.12,t);
 let z=.06-.45*wind+(high?.42+.14*lift:.21+.35*swingThrough)*hit;
 if(reverse)z=-.07-.4*hit+.16*wind;
 stepIK(p,-1,z,.35*wind+(high?lift:mix(.09,lift,swingThrough))*hit,.109+((high?.08:0)+(mode==='halfPunt'?.36:0))*swing,.78*wind-.22*hit,cut?.51*swing:0);
 arm(p,1,-.44*wind+.55*hit,.22+.81*swing,.37);arm(p,-1,.42*wind-.39*hit,.25+.36*swing,.56)
}
function part(p,limb,x=0,y=0,z=0){return limb.localToWorld(v3(x,y,z))}
function boot(p,s=-1){return part(p,p.legs[+(s>0)].foot,0,-.02,.164)}
function palm(p,s){return part(p,p.arms[+(s>0)].fore,0,-(p.i===3?.307:.284),.012)}
const betweenHands=p=>interpolate(palm(p,-1),palm(p,1),.5);
// Solve both arm segments in torso space, bending the elbow toward the outside.
function reach(p,s,world){
 const a=p.arms[+(s>0)],r=p.torso.worldToLocal(world.clone()).sub(a.upper.position);
 const l1=.312,l2=p.i===3?.307:.284,dist=clamp(r.length(),.08,l1+l2-.001);
 const d=r.normalize(),offset=v3(s*.62,-.65,-.53);
 offset.addScaledVector(d,-offset.dot(d)).normalize();
 const fore=(dist*dist+l1*l1-l2*l2)/(2*dist);
 const elbow=d.clone().multiplyScalar(fore).addScaledVector(offset,sq(Math.max(0,l1*l1-fore*fore)));
 const lower=d.clone().multiplyScalar(dist).sub(elbow).normalize();
 a.upper.quaternion.setFromUnitVectors(v3(0,-1,0),elbow.normalize());
 a.fore.quaternion.setFromUnitVectors(v3(0,-1,0),lower.applyQuaternion(a.upper.quaternion.clone().invert()))
}
function hold(p,c,spread=.113){
 for(const s of [-1,1])reach(p,s,c.clone().add(V(s*spread*cos(p.body.rotation.y),-s*spread*sin(p.body.rotation.y))));
 return betweenHands(p)
}
function local(p,x,y,z){return part(p,p.body,x,y,z)}
function tiltRig(p,roll,pitch,hipY){
 const center=p.hip.position.clone().multiply(p.body.scale);
 p.body.rotation.z=roll;p.body.rotation.x=pitch;
 p.body.position.add(v3(0,hipY,0).sub(center.applyQuaternion(p.body.quaternion)))
}
function floorRig(p,min=0){
 const sy=p.body.scale.y;
 let lowest=part(p,p.head).y-.134*sy;
 for(let j=0;j<2;j++){
  const l=p.legs[j],a=p.arms[j];
  lowest=Math.min(lowest,part(p,l.shin).y-.057*sy,part(p,l.foot,0,-.068,.17).y-.019*sy,part(p,l.foot,0,-.066,-.02).y-.02*sy,part(p,a.upper).y-.082*sy,part(p,a.fore).y-.046*sy,palm(p,a.s).y-.055*sy)
 }
 lowest=Math.min(lowest,part(p,p.hip).y-.14*p.width);
 if(lowest<min)p.body.position.y+=min-lowest
}
function flipRig(p){
 p.body.position.x*=-1;
 function flip(o){o.rotation.y*=-1;o.rotation.z*=-1}
 flip(p.body);flip(p.hip);flip(p.torso);flip(p.head);
 for(const [limbs,keys] of [[p.legs,['thigh','shin','foot']],[p.arms,['upper','fore']]])for(const k of keys){
  const a=limbs[0][k],b=limbs[1][k],r=a.rotation.clone();a.rotation.copy(b.rotation);b.rotation.copy(r);flip(a);flip(b)
 }
}
function goalie(i,pos,t,ready=1){
 const p=place(i,pos,0,t,0,0,.21+.21*ready);
 p.torso.rotation.x=.13+.17*ready;p.head.rotation.x=-.13;
 for(const s of [-1,1]){
   arm(p,s,-.18-.12*ready,.39+.15*ready,.48+.42*ready);
   stepIK(p,s,.015*s,0,.26+.06*ready)
 }
 return p
}
function jump(p,t,amount){
 const fly=clamp(1-(t/.34)**2),curl=peak(t,-.395,.18)+peak(t,.399,.21);
 p.body.position.y+=amount*fly;p.hip.position.y-=.16*curl;
 for(const s of [-1,1]){
  stepIK(p,s,.14*s*fly,fly*(s>0?.05:.16),.14,.51*fly);
  arm(p,s,-.33*fly,.22+fly*.74,.66)
 }
 p.torso.rotation.x+=.26*curl-.17*fly
}
function slide(p,t){
 const fall=ease(-.53,-.024,t)*(1-ease(.61,1.74,t)),f=fall;
 p.torso.rotation.x=.16-.49*f;
 leg(p,-1,-.28-1.22*f,.52*(1-f),.09,.15*f);
 leg(p,1,-.31-1.66*f,.53+.76*f,.13+.28*f);
 arm(p,1,.25+.51*f,.2+.47*f,.17);arm(p,-1,-.47*f,.27+.46*f,.51);
 tiltRig(p,-.31*f,0,mix(.89,.19,f)*p.body.scale.y);floorRig(p)
}
function shuffle(p,t,power){
 const v=sin(t*10);
 p.hip.position.y-=.029*Math.abs(v)*power;
 for(const s of [-1,1])stepIK(p,s,.018*s,.102*power*Math.max(0,v*s),.24+power*.14*v*s)
}
function shotPoint(pos,yaw=PI,i=0,z=.411,y=radius){
 const w=players[i].width;
 return pos.clone().add(V((-.19*cos(yaw)+z*sin(yaw))*w,(.19*sin(yaw)+z*cos(yaw))*w,y))
}
function rotateBall(pos,t){
 ball.position.copy(pos);ball.position.y=Math.max(radius,pos.y);
 ball.rotation.set(t*14,t*4,t*-5);
 ballShadow.position.set(pos.x,.009,pos.z);ballShadow.material.opacity=.88/(1+4*(ball.position.y-radius));ballShadow.scale.setScalar(1+(ball.position.y-radius)*.72)
}
function finish(pos,t,a,b){
 if(state.mirror){
   pos=pos.clone();pos.x*=-1;
   if(a){a=a.clone();b=b.clone();a.x*=-1;b.x*=-1}
   players.forEach(flipRig);camInfo.center.x*=-1;camInfo.azimuth*=-1
 }
 rotateBall(pos,t);if(a&&b)route(groundPt(a),groundPt(b));else pathGuide.visible=false;
 applyEdits();
 for(const p of players){
  const hip=part(p,p.hip),o=shadows[p.i];
  o.position.set(hip.x,.008,hip.z);o.rotation.order='YXZ';o.rotation.y=p.body.rotation.y;o.material.opacity=.54;
  if(state.player===p.i)selected.position.set(hip.x,0,hip.z)
 }
 ballShadow.position.x=ball.position.x;ballShadow.position.z=ball.position.z
}
// Goalkeeper techniques are defined around the actual glove or boot contact.
const dives={collapse:[.42,.34,.74],diveLow:[1.38,.39,1.73],diveMid:[1.42,1.01,1.5],diveHigh:[1.42,1.39,1.02],parry:[1.65,1.13,1.34],tip:[.83,1.49,.59],double:[1.14,.78,1.37],extend:[1.92,1.12,1.39]};
function keeper(k,t){
 const d=dives[k],leap=['high','claim','punch','fist','recover'].includes(k);
 const one=['rush','sweep','kblock','smother','spread','leg'].includes(k);
 const holdLow=['scoop','bounce','smother'].includes(k);
 const prep=ease(-.62,-.15,t),recover=ease(.49,1.51,t),act=prep*(1-recover);
 const react=ease(-.39,-.025,t)*(1-ease(.14,.59,t));
 const lateral=k==='setstep'?-.95*(1-ease(-1.53,-.23,t)):k==='recover'?1.55*(1-ease(-1.65,-.09,t)):k==='claim'||k==='fist'?1.14*prep:0;
 const z=one?1.1+3.4*ease(-1.42,.08,t):k==='recover'?1+3.3*(1-ease(-1.84,-.18,t)):k==='claim'?1+1.72*prep:1.02;
 const p=goalie(3,atGoal(lateral,z),t,1-.74*recover);
 if(d){
  const [span,apex,roll]=d;
  const start=k==='collapse'?-.35:-.52;
  const x=ease(start,.37,t),finish=ease(.02,.46,t),up=k==='double'?ease(.26,.91,t):ease(.8,1.91,t);
  const extend=ease(start,.004,t)*(1-up);
  const spring=peak(t,start,.19);
  p.body.position.x=span*clamp((t-start)/(-start),0,1)+.46*ease(0,.45,t)+.12*up;
  p.body.position.z+=x*.36;
  if(k==='double'){p.body.position.x*=1-up;p.body.position.z-=.36*up}
  const h=mix(mix(.825-.183*spring,apex,ease(start,-.04,t)),.209,finish);
  const a=mix(roll*ease(start,.016,t),1.44,finish)*(1-up);
  p.torso.rotation.set(.076+.21*up,.06,-.06*extend);
  p.head.rotation.set(.08,.13,.21*extend);
  for(const s of [-1,1]){
   leg(p,s,-.33+(s===1?.25:-.06)*extend,.69-.36*extend,.27-.19*extend,.21*extend)
  }
  tiltRig(p,-a,0,mix(h,.894,up)*p.body.scale.y);
  const cradled=['collapse','diveLow','diveMid','diveHigh'].includes(k);
  const draw=cradled?ease(.044,.55,t):ease(.25,.83,t);
  const hg=mix(1.03,mix(k==='collapse'?1.56:1.97,1.25,draw),extend);
  for(const s of [-1,1]){
   const lone=(k==='parry'||k==='extend'||k==='tip')&&s<0;
   reach(p,s,local(p,s*mix(.34,.112,extend),lone?1.28:hg,mix(.39,.312,extend)+.06*draw))
  }
  floorRig(p);
  const c=cradled?betweenHands(p):palm(p,1);
  return c.add(V(.01,.067))
 }
 if(k==='sweep'){
  p.body.rotation.y=.5;kick(p,t,'drive');return boot(p).add(V(0,.093)).setY(radius)
 }
 if(one&&!holdLow){
   const power=act,split=k==='spread'?1.28:k==='leg'?1.12:.81;
   p.hip.position.y=mix(.812,k==='spread'?.303:k==='leg'?.49:.382,power);
   for(const s of [-1,1]){
    if(s>0||k==='spread')leg(p,s,-.29,.5-.38*power,.21+(split-.21)*power,.2*power);
    else leg(p,s,-.35+.29*power,.64+1.09*power,.22+.18*power);
    arm(p,s,-.26,.4+power*(k==='rush'?1.45:1.02),.61-.44*power)
   }
   floorRig(p);
   return k==='rush'?palm(p,1).add(V(0,.074)):k==='kblock'?part(p,p.legs[1].shin,0,0,.127):boot(p,1).add(V(0,.09))
 }
 if(holdLow){
   const low=windowed(t,-.54,0,.82),sm=k==='smother';
   p.hip.position.y-=.32*low;
   p.torso.rotation.x+=low*(sm?1.19:.89);p.head.rotation.x-=low*.56;
   for(const s of [-1,1])stepIK(p,s,.092*s,.02,.26);
   if(sm){
    const down=ease(-.51,.099,t)*(1-ease(.63,1.71,t));
    for(const s of [-1,1])leg(p,s,.95*down-.23,.44,.19);
    p.torso.rotation.x=.18+down*1.4;
    p.hip.position.y=mix(.81,.22,down)
   }
   hold(p,local(p,0,1.09-(sm?.89:.91)*low,.47+(sm?.52:.21)*low));
   floorRig(p);return betweenHands(p).add(V(0,.021))
 }
 if(leap){
   jump(p,t,k==='claim'?.42:k==='recover'?.28:.32);
   const f=ease(-.48,-.063,t)*(1-ease(.066,.61,t));
   for(const s of [-1,1]){
    const far=k==='fist'&&s===-1;
    reach(p,s,local(p,s*(.24-.14*f),1.1+(far?.21:.91)*f,.39-.21*f))
   }
   return (k==='fist'?palm(p,1):betweenHands(p)).add(V(0,.071))
 }
 if(k==='setstep')shuffle(p,t,1-prep);
 const level=k==='face'?1.64:k==='basket'?.99:1.28;
 return hold(p,local(p,0,mix(1.09,level,react),.426+.17*react)).add(V(0,.053))
}
function saves(t){
 const k=active.id,one=['smother','leg','spread','kblock','sweep','rush'].includes(k),loft=['claim','fist','punch','high','recover'].includes(k);
 const hit=keeper(k,0),live=keeper(k,t);
 const flight=loft?1.04:one?.42:.68;
 const spot=atGoal(loft?-5.82:-1.95,loft?6.6:one?7.63:8.56);
 const yaw=angle(spot,hit),origin=shotPoint(spot,yaw);
 const mover=move(0,spot.clone().add(V(-1.21,2.1)),spot,t,-1.86,-flight-.083,yaw);
 kick(mover,t+flight,loft?'cross':'drive');
 const partner=move(1,atGoal(4.53,7.46),atGoal(3.66,4.07),t,-1.54,.44);
 partner.head.rotation.y=-.47;
 move(2,atGoal(-4.87,3.4),atGoal(-3.89,1.85),t,-1,.75,1);
 const parried=['tip','punch','fist','parry','extend','leg','spread','kblock','rush','sweep','double'].includes(k);
 let pos=path(origin,hit,(t+flight)/flight,loft?1.69:one?.042:.268,loft?.47:.03);
 if(k==='bounce'){
  const floor=atGoal(-.27,2.46,radius);
  pos=t<-.166?path(origin,floor,(t+flight)/(flight-.166),.62):path(floor,hit,(t+.166)/.166,.082)
 }
 let end=hit;
 if(t>=0){
  if(parried){
   end=k==='tip'?atGoal(1.9,-2.52,2.35):k==='sweep'?atGoal(6.9,19,radius):loft?atGoal(-6.5,12,radius):atGoal(6.7,3.84,radius);
   pos=path(hit,end,t/(k==='tip'?.65:loft||k==='sweep'?1.52:1.05),k==='tip'?.65:loft?1.91:k==='sweep'?1.72:.52);
   if(k==='double'){
     const rebound=atGoal(-1.61,4.18),strike=shotPoint(rebound,PI,1),second=keeper('scoop',0);
     const other=move(1,atGoal(-2.95,6.2),rebound,t,0,.55,angle(rebound,second));kick(other,t-.67,'ground');
     const here=t<.91?keeper('double',t):keeper('scoop',t-1.34);
     pos=t<.67?path(hit,strike,t/.67,.41):t<1.34?path(strike,second,(t-.67)/.67,.046):here;
     end=t<.67?strike:second
   }
  }else pos=live
 }else if(k==='double')waitAt(1,atGoal(-2.95,6.2),hit,t);
 const follow=parried?ease(0,1.25,t):0;
 const aim=atGoal(0,one?4:4.15,.83);
 if(loft)aim.x-=1.4*(1-ease(-1.2,-.37,t));
 if(k!=='double')aim.lerp(end,.53*follow);
 aim.y=.83+follow*.17;
 target(aim,loft?6.74:5.31,one?4.8:4.06,loft?.12:-.07);
 finish(pos,t,t>0&&parried?hit:origin,t>0&&parried?end:hit)
}
function shooting(t){
 const k=active.id,air=active.kind==='air',header=match('head','backhead','dhead','clear');
 const distance=k==='free'?19.5:k==='penalty'?11:k==='round'?5.37:air?7.57:9.4;
 const a=atGoal(k==='penalty'?-.19:-1.14,distance);
 const yaw=match('backhead','bicycle','clear')?0:match('sidevolley')?2.1:PI-.18;
 if(k==='penalty')a.x=-.19;
 const end=atGoal(k==='clear'?5.8:k==='finesse'||k==='ground'?-2.78:k==='chip'?.53:2.76,k==='clear'?21:-.53,k==='clear'?radius:k==='ground'?.16:k==='drive'?1.02:1.91);
 const flight=shotDuration(),response=reactions[state.reaction];
 if(paired())end.copy(keeper(response,0));
 const runup=match('round')?V(-1.13,4.8):V(-.78,2.68);
 function striker(u){
   const p=move(0,a.clone().add(runup),a,u,-1.46,-.24,yaw);
   if(header){
    if(k==='dhead'){
      const dive=ease(-.5,.15,u)*(1-ease(.57,1.71,u));
      tiltRig(p,0,1.41*dive,mix(.91,.29,dive)+.44*peak(u,-.1,.61));
      p.torso.rotation.x+=.09*dive;p.head.rotation.x-=.43*dive;
      for(const s of [-1,1]){arm(p,s,-1.09*dive,.32,.44);leg(p,s,-.14,.39,.17)}floorRig(p)
    }else{
      jump(p,u,k==='backhead'?.22:.39);
      p.torso.rotation.x+=.5*peak(u,.08,.29)-.34*peak(u,-.2,.18);
      p.head.rotation.x+=.32*peak(u,.03,.19)
    }
    return part(p,p.head,0,.077,.166)
   }
   if(match('bicycle','sidevolley')){
     const back=k==='bicycle',airborne=windowed(u,-.58,-.03,.49),fall=ease(-.51,.25,u)*(1-ease(.77,1.8,u));
     const swing=ease(-.23,.031,u)*(1-ease(.16,.67,u));
     tiltRig(p,back?0:-1.37*fall,back?-1.59*fall:-.21*fall,mix(.87,.22,fall)+.82*airborne);
     leg(p,-1,-.25-(back?1.47:1.12)*swing,.39-.32*swing,.16+.41*swing);
     leg(p,1,-.35-1.14*peak(u,-.25,.34),.43+.32*airborne,.11);
     for(const s of [-1,1])arm(p,s,.21,.18+fall*.94,.22);
     floorRig(p);return boot(p).add(V(0,-.07,.075))
   }
   if(k==='fake')kick(p,u+.72,'inside');
   kick(p,u,k);
   if(air)return boot(p).add(V(0,-.113,.027)).setY(Math.max(radius,boot(p).y));
   return shotPoint(a,yaw)
 }
 const origin=striker(0);striker(t);
 const crossFrom=atGoal(-5.46,distance+.58,radius);
 let pos=origin.clone();
 if(t<0&&(air||k==='first')){
  const lob=header||k==='bicycle'?1.05:.48;
  if(k==='halfvolley'){
    const ground=origin.clone().add(V(-.91,.26)).setY(radius);
    pos=t<-.156?path(crossFrom,ground,(t+1.11)/.954,.85):path(ground,origin,(t+.156)/.156,.062)
  }else pos=path(crossFrom,origin,(t+1.13)/1.13,k==='first'?.013:lob)
 }
 if(k==='round'&&t<0)pos=path(shotPoint(a.clone().add(runup),yaw),origin,ease(-1.51,-.24,t),.041,-.22);
 if(t>0){
  pos=path(origin,end,t/flight,k==='chip'?1.53:k==='free'?1.45:k==='clear'?3.2:k==='ground'?.025:.23,k==='finesse'?-1.25:k==='free'?1.38:0);
  if(t>flight&&k!=='clear'&&!paired()){
   const l=clamp((t-flight)/.79);
   pos.z-=.67*sin(l*PI);pos.y=mix(end.y,radius,clamp(l*1.49)**2)+.19*Math.max(0,sin((l-.674)*PI*3))*l
  }
 }
 if(k==='free'){
   for(const i of [1,2]){const p=place(i,atGoal(i===1?-.77:-.12,distance-9.15),0,t);jump(p,t-.44,.294)}
 }else{
   const mate=waitAt(1,air||k==='first'?crossFrom.clone().add(V(-.39,.06)):atGoal(4.1,6.21),origin,t);
   if(air||k==='first')kick(mate,t+1.13,'cross');
   if(k==='round')slide(move(2,atGoal(2.23,4.6),atGoal(-.07,6.72),t,-1.24,-.3,-.8),t+.3);
   else waitAt(2,atGoal(3.65,2.8),origin,t)
 }
 if(paired()){
  const receiving=keeper(response,t-flight);
  if(t>=flight){
    if(response==='parry'||response==='tip'){
     const up=response==='tip';
     pos=path(end,atGoal(up?2.1:5.1,up?-2.55:3.92,up?2.17:radius),(t-flight)/.77,up?.69:.48)
    }else pos=receiving
  }
 }else if(k==='clear')goalie(3,atGoal(0,1),t);
 else{
  keeper(k==='ground'?'diveLow':match('chip','free')?'high':'diveMid',t-flight-.134);
  if(end.x<0)flipRig(players[3]);
  if(k==='chip'||k==='round')players[3].body.position.z+=2.5
 }
 const framing=atGoal(-.19,distance*.61,.92);
 if(air||k==='first')framing.x-=1.86*(1-ease(-1.27,-.14,t));
 if(k==='clear'){framing.lerp(end,.81*ease(0,1.73,t));framing.y=1.36}
 target(framing,Math.max(6.3,distance*.57),distance*.56,.32);
 finish(pos,t,t<0&&(air||k==='first')?crossFrom:origin,t<0&&(air||k==='first')?origin:end)
}
function passPlay(t){
 const k=active.id,isLong=match('cross','long'),wall=k==='wall',heel=k==='heel',through=k==='through';
 const a=k==='kickoff'?V(-.4,-.18):k==='cross'?atGoal(-14,5):V(isLong?-6.8:-3.45,1.01);
 const b=k==='kickoff'?V(5,1.7):k==='cross'?atGoal(.84,4.2):V(isLong?6.8:3.44,through?-3.06:-.91);
 const yaw=angle(a,b)+(heel?PI:0);
 const source=k==='kickoff'?V(0,0,radius):shotPoint(a,yaw,0,heel?-.417:.41);
 const hit=shotPoint(b,angle(b,a),1);
 const time=isLong?1.53:wall?.68:.91;
 const after=a.clone().add(V(1.48,-2.61));
 const start=a.clone().add(V(-1.11,.62));
 const p=t<0?move(0,start,a,t,-1.41,-.35,yaw):move(0,a,after,t,.28,1.32,turn(yaw,angle(a,after),ease(.25,.61,t)));
 kick(p,t,k);
 const teammate=move(1,b.clone().add(V(-1,through?4:1)),b,t,-.51,time-.13,angle(b,a));
 if(wall)kick(teammate,t-time,'inside');
 else stepIK(teammate,-1,.128,.073*peak(t,time,.2),.12,.08,.6);
 const middle=interpolate(a,b,.5);
 move(2,middle.clone().add(V(.52,2.24)),middle.clone().add(V(.11,.98)),t,-1,.43,angle(middle,a));
 waitAt(3,middle.clone().add(V(1.63,-2.55)),middle,t);
 let pos=path(source,hit,t/time,isLong?(k==='cross'?2.26:2.82):.031,k==='outside'?-1.09:k==='cross'?1.11:0);
 if(wall&&t>time)pos=path(hit,shotPoint(after,yaw), (t-time)/.86,.039);
 if(through&&t>time)pos=path(hit,b.clone().add(V(1.42,-.86)).setY(radius),(t-time)/.62,.024);
 target(middle.clone().setY(.95),isLong?10:5.44,4,.07);
 finish(pos,t,t>time&&wall?hit:source,t>time&&wall?after:hit)
}
function trapPlay(t){
 const k=active.id,where=V(.41,0),side=k==='outer'?-1:1;
 function receive(u){
  const rot=k==='half'?1.2-2.54*ease(-.11,.54,u):1.06;
  const p=place(0,where,rot,u);
  const f=peak(u,0,.39);
  if(k==='chest'||k==='soft'){
    p.torso.rotation.x-=.39*f;p.head.rotation.x+=.2*f;
    for(const s of [-1,1])arm(p,s,.11,.23+.59*f,.4);
    return k==='soft'?part(p,p.head,0,.045,.201):part(p,p.torso,0,.4,.242)
  }
  if(k==='thigh'){
    leg(p,-1,-.29-f*1.19,.51+1.04*f,.1);
    return part(p,p.legs[0].thigh,0,-.31,.164)
  }
  const h=k==='sole'?.216:k==='instep'?.19:.072;
  stepIK(p,-1,.068+f*.163,h*f,.09+.16*f*(k==='outer'),-.21*f,.16+.59*side*f);
  const contact=boot(p);
  if(k==='sole')contact.y=radius;
  else if(k==='instep')contact.y+=.148;
  else contact.add(V(.09,.04)).setY(radius);
  return contact
 }
 const hit=receive(0);receive(t);
 const origin=V(4.85,2.17,radius),kickTime=-.96;
 kick(waitAt(1,origin.clone().add(V(.33,.18)),hit,t),t-kickTime,'inside');
 waitAt(2,V(-2.46,2.64),where,t);waitAt(3,V(-3.24,-2.47),where,t);
 const landing=k==='sole'?hit:where.clone().add(V(k==='half'?-.69:.66,k==='outer'?1.34:k==='inner'?-.73:.3)).setY(radius);
 let pos=path(origin,hit,(t-kickTime)/(-kickTime),hit.y>.3?.67:.024);
 if(t>=0){
  const u=clamp(t/(hit.y>.4?.63:.48));
  pos=interpolate(hit,landing,u);pos.y=mix(hit.y,landing.y,u*u);
  if(hit.y>.33)pos.y+=.164*Math.max(0,sin((t-.63)*10))*clamp((1.34-t)*2)
 }
 target(V(.49,0,.86),5.64,4.2,.25);finish(pos,t,t<0?origin:hit,t<0?hit:landing)
}
function skillPlay(t){
 const k=active.id;
 const x=k==='cut'?2.07:k==='chop'?-2.12:k==='drag'?-1.53:k==='feint'?1.69:.16;
 const z=k==='drag'?-1.45:k==='shield'?.34:2.54;
 const f=ease(-1.46,1.74,t),cut=ease(-.08,.89,t),beat=peak(t,0,.43),r=1-ease(.03,1.53,t);
 const a=V(-.43,-2.84),b=V(x,z);
 const center=trace(t,[[-1.39,a],[-.18,V(0,-.19)],[.18,V(.03,.18)],[1.67,b]]);
 const yaw=k==='roulette'?tau*ease(-.39,.62,t):k==='shield'?-1.15+.85*sin(t*3):angle(V(0,0),b)*cut;
 const p=place(0,center,yaw,t,Math.max(.07,(.21+.54*(1-beat))*sin(PI*f)**.45),f*5.62);
 let pos=center.clone().add(V(.16*sin(10*t),.41+.19*Math.abs(sin(8*t)),radius+.025*Math.abs(sin(11*t))));
 if(k==='scissor'){
  const f=ease(-.32,.147,t);
  stepIK(p,-1,.077+beat*.48,.25*beat,.1+beat*(f-.44)*1.78,-.22*beat);
  pos.x=.08;pos.z=center.z+.43;p.torso.rotation.z=.47*beat
 }else if(k==='feint'||k==='shield'){
  p.torso.rotation.z=.57*peak(t,-.18,.42)-.32*peak(t,.22,.28);
  arm(p,1,-.17,k==='shield'?1.16:.28+beat*.81,.48);
  if(k==='shield')pos=center.clone().add(V(-.44,.09,radius));
 }else if(k==='roulette'){
  pos=center.clone().add(V(.44*sin(yaw),.44*cos(yaw),radius));stepIK(p,-1,.33,.18*beat,.09)
 }else if(k!=='carry'){
  const lead=k==='drag'?-1:1;
  pos.x+=.29*beat*(x<0?-1:1);pos.z-=.76*(1-lead)*.5*cut;
  stepIK(p,x<0?-1:1,.29,beat*(k==='drag'?.211:.079),.17+.09*beat,-.13*beat,.36*beat)
 }
 if(k!=='drag'&&k!=='shield'&&k!=='roulette')pos.x+=.32*sin(yaw)*(1-r);
 const def=move(2,V(1.44,2.55),k==='shield'?V(.63,.33):V(x<0?1.16:-1.12,1.37),t,-1.35,.46,PI);
 shuffle(def,t,.49);
 waitAt(1,V(-3.49,-1.35),center,t);waitAt(3,V(3.76,-1.4),center,t);
 target(V(0,0,.87),4.91,4.24,.44);
 finish(pos,t,a,b)
}
function defence(t){
 const k=active.id,a=V(-3.36,1.36),b=V(3.07,-1.33),f=ease(-1.52,1.32,t);
 const striker=match('intercept','block')?V(-3.26,.61):interpolate(a,b,f);
 const p=place(0,striker,2.02,t,match('intercept','block')?0:.69,f*6.8);
 const pt=shotPoint(striker,2.02);
 const teammate=V(3.84,1.05);waitAt(1,teammate,striker,t);waitAt(3,V(1.7,-3.05),striker,t);
 const start=V(2.22,-1.83),end=V(-.85,.35);
 let pos=pt.clone(),def;
 if(k==='cover'){
  def=move(2,V(-1.96,-2.81),V(3.04,-2.51),t,-1.23,1.29,.34);shuffle(def,t,.63)
 }else if(k==='duel'){
  def=place(2,striker.clone().add(V(.32,-.51+.19*peak(t,0,.47))),2.02,t,.72,f*6.8);
  def.torso.rotation.z=.32*peak(t,0,.61);p.torso.rotation.z=-def.torso.rotation.z
 }else if(k==='jockey'){
  def=place(2,striker.clone().add(V(1.19,-1.08+.46*sin(4*t))),-1.21,t,0,0,.54);shuffle(def,t,.91)
 }else if(k==='press'){
  def=move(2,V(3.96,-2.64),V(.74,-.22),t,-1.39,.05,-1.28);
  def.torso.rotation.x+=.34*peak(t,.04,.38);if(t>0)pos=path(pt,teammate,t/.85,.046)
 }else{
  const slideMode=k==='slide',block=k==='block';
  const tackleEnd=slideMode?V(.91,-.31):V(.12,.39);
  const actor=u=>{
   const q=move(2,start,tackleEnd,u,-1.31,-.015,-1.28);
   if(slideMode)slide(q,u);
   else{
    q.hip.position.y-=.104*peak(u,0,.38);
    stepIK(q,-1,.42*peak(u,0,.58),block?.37*peak(u,0,.54):.042,.215);
    if(block)q.torso.rotation.y=-.76*peak(u,0,.44)
   }
   return boot(q).add(V(-.084,.04)).setY(block?.42:radius)
  };
  const meet=actor(0);actor(t);
  if(match('block','intercept'))kick(p,t+.59,'inside');
  const exitPoint=match('intercept','poke')?V(-1.3,-.56,radius):V(-2.03,2.87,radius);
  pos=t<0?path(pt,meet,(t+.59)/.59,block?.16:.018):path(meet,exitPoint,t/.78,block?.43:.053)
 }
 target(V(0,0,.78),5.38,4.03,.18);finish(pos,t,a,b)
}
function running(t){
 const k=active.id,f=clamp((t+1.77)/3.7),len=match('walk')?3:match('jog','back','shuffle')?5.58:9;
 const a=V(-len/2,.51),b=V(len/2,-.52);
 function position(v){
   let x=interpolate(a,b,smooth(v));
   if(k==='overlap')x.z-=2.65*sin(PI*v);
   if(k==='check')x=trace(v,[[0,a],[.39,V(-.82,1.59)],[.56,V(-1.95,-.1)],[1,b]]);
   if(k==='break')x=interpolate(a,b,ease(.1,.66,v));
   return x
 }
 const pos=position(f),next=position(f+.002),prev=position(f-.002);
 const power=clamp(next.distanceTo(prev)/.055);
 const yaw=k==='back'?-1.43:k==='shuffle'?0:angle(prev,next);
 const p=place(1,pos,yaw,t,k==='shuffle'?0:power,k==='back'?-len*smooth(f):len*smooth(f));
 if(k==='shuffle')shuffle(p,t,power);
 if(k==='break')p.torso.rotation.x-=.41*peak(t,.57,.32);
 waitAt(0,V(-2.1,2.64),pos,t);waitAt(2,V(1.16,1.96),pos,t);waitAt(3,V(2.56,-3.18),pos,t);
 target(V(0,-.3,.9),5.94,4.17,.11);finish(V(-1.73,2.38,radius),t,a,b)
}
function distribute(t){
 const k=active.id,corner=k==='corner',line=k==='throwin',i=(line||corner)?0:3;
 const a=corner?atGoal(-33.45,.6):line?V(-34.28,2.5):atGoal(.12,k==='gkick'?5.5:3.41);
 const long=match('gkick','corner','over','switch','punt','drop','halfPunt');
 const b=corner?atGoal(-3.3,4.2):line?V(-26.26,1.21):atGoal(long?5.26:3.21,long?24.2:11.36);
 const yaw=angle(a,b),duration=long?2.39:1.29;
 function sender(u){
   const step=match('gkick','short','switch','corner');
   const p=move(i,a.clone().add(V(-1.04*sin(yaw),-1.04*cos(yaw))),a,u,-1.34,-.34,yaw);
   if(step){kick(p,u,k);return shotPoint(a,yaw,i)}
   if(line){
     const f=ease(-.53,.135,u);
     p.torso.rotation.x+=-.267+.67*f;
     for(const s of [-1,1])arm(p,s,-3.72+1.96*f,.05,.49*(1-f));
     return betweenHands(p)
   }
   if(match('roll','over','sling')){
     const h=ease(-.64,.27,u);
     if(k==='roll'){
      p.hip.position.y-=.51*peak(u,0,.63);p.torso.rotation.x+=.81*peak(u,0,.47);
      stepIK(p,1,.4,0,.18);stepIK(p,-1,-.54,0,.12);
      arm(p,-1,1.01-3.31*h,.16,.08)
     }else if(k==='over')arm(p,-1,1.26+4.36*h,.13,.11);
     else {arm(p,-1,.17-1.66*h,1.36-.87*h,.15);p.torso.rotation.y=.91-1.69*h}
     arm(p,1,-.52,.58,.52);floorRig(p);
     return palm(p,-1).add(V(.087*sin(yaw),.087*cos(yaw),-.014))
   }
   kick(p,u,k);
   if(k==='halfPunt')p.torso.rotation.z=-.51*peak(u,0,.43);
   if(u<-.38)return hold(p,local(p,-.15,1.16,.53));
   return boot(p).add(V(.08*sin(yaw),.08*cos(yaw),.083))
 }
 const origin=sender(0),release=sender(-.39),live=sender(t);
 const dest=shotPoint(b,angle(b,a),1);
 let pos=origin;
 if(t<0){
   if(line||match('roll','over','sling'))pos=live;
   if(match('punt','halfPunt','drop')){
    if(t<-.39)pos=live;
    else if(k==='drop'){
     const floor=interpolate(release,origin,.88).setY(radius);
     pos=t<-.089?interpolate(release,floor,clamp((t+.39)/.301)**2):path(floor,origin,(t+.089)/.089,.07)
    }else pos=interpolate(release,origin,clamp((t+.39)/.39)**2)
   }
 }else pos=path(origin,dest,t/duration,long?4.37:k==='roll'?.017:line?1.04:k==='short'?.02:.58,corner?2.41:0);
 waitAt(1,b,a,t);waitAt(2,interpolate(a,b,.57).add(V(1.6,1.2)),a,t);
 if(i===3)waitAt(0,a.clone().add(V(-3,5)),b,t);else waitAt(3,corner?atGoal(.22,1):a.clone().add(V(5,-3)),b,t);
 const cameraTrack=ease(0,duration,t);
 const aim=interpolate(a,b,.12+.72*cameraTrack);aim.y=1.15+(long?1.93*sin(cameraTrack*PI):0);
 target(aim,6.1+(long?3.77*sin(cameraTrack*PI):0),4.62,corner||line?.23:2.55);
 finish(pos,t,origin,dest)
}
function freeform(){
 const starts=[[-1.25,5.4],[2.23,4.8],[-3.64,2.3],[0,1]];
 for(let i=0;i<4;i++){
  const p=players[i];neutral(p);
  p.body.position.copy(atGoal(...starts[i],-p.sole*p.body.scale.y));p.body.rotation.set(0,i===0?PI:0,0,'YXZ');
  for(const l of p.legs)l.thigh.rotation.order='ZXY'
 }
 target(atGoal(0,3,.92),5.46,4.21);
 finish(atGoal(-.73,5.01,radius),0)
}
const partNodes=p=>[p.body,p.body,p.hip,p.torso,p.head,p.arms[0].upper,p.arms[0].fore,p.arms[1].upper,p.arms[1].fore,...p.legs.flatMap(a=>[a.thigh,a.shin,a.foot])];
function interpolateKeys(keys,time){
 if(!keys?.length)return [0,0,0];
 let lower=[0,0,0,0],upper=[1000,0,0,0];
 for(const row of keys){
  if(row[0]===time)return row.slice(1);
  if(row[0]<time)lower=row;
  else{upper=row;break}
 }
 return lower.slice(1).map((v,i)=>mix(v,upper[i+1],ease(lower[0],upper[0],time)))
}
function applyEdits(){
 const data=tracks.get(active.id);if(!data)return;
 for(const [name,keys] of Object.entries(data)){
  const [n,j]=name.split('-').map(Number);
  const o=n===4?ball:partNodes(players[n])[j];
  const [x,y,z]=interpolateKeys(keys,phase*125);
  if(!j){o.position.add(v3(x,y,z));if(n===4)o.position.y=Math.max(radius,o.position.y)}
  else{o.rotation.x+=x*R;o.rotation.y+=y*R;o.rotation.z+=z*R}
 }
}

 const routines={pass:passPlay,trap:trapPlay,run:running,skill:skillPlay,defence,shot:shooting,air:shooting,save:saves,distribute,set:distribute,freeform};
 function step(clip,progress){
   active=clip;phase=8*progress;
   if(drill()){frame();target(v3(),6.26,4)}
   else routines[active.kind](msTime()-active.peak);
 }
 return {step,place,part,home,camInfo,palm,boot,interpolateKeys};
}
const api={create,byId,groups,clips,blank};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.PSMotionEngine=api;
})(typeof window!=='undefined'?window:null);
