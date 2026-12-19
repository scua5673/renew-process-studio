const test=require('node:test');
const assert=require('node:assert/strict');
const Training=require('../studio/community-training');
const Sections=require('../studio/community-sections');
const TX=require('../studio/community-tax');
const Detail=require('../studio/community-detail');
const index=require('../studio/packs/index.json');
const owner=Training.catalog.owner;

test('member posts stay separate from the Process catalog and the Process ideas feed',()=>{
  assert.equal(Sections.group('ideas'),'field');
  assert.equal(Sections.initial('', 'ideas'),'ideas');
  assert.equal(Sections.initial('?letter=3','ideas'),'proc');
  const idea={id:'PI-12',owner,owner_name:'new name'};
  assert.equal(Training.idea(idea),true);
  assert.equal(Training.known(idea),false);
  assert.equal(Training.idea({...idea,owner:'another-member',owner_name:'프로세스'}),false);
  assert.equal(Training.idea({...idea,id:'C123'}),false);
  assert.equal(Training.idea({...idea,deleted:true}),false);
  assert.equal(Training.idea({...idea,id:Training.catalog.posts[0].id}),false);
  assert.deepEqual(Training.read([idea]),[]);
  const params=new URLSearchParams(Training.exclude());
  assert.equal(params.get('or'),'(owner.neq.'+owner+',id.not.like.PI-*)');
});

test('the detail sheet labels the collection and shows the authored exercise fields',()=>{
  const item={name:'훈련',method:'진행',coaching:'지도',prog:'발전',space:'12m',minutes:12};
  for(const [key,label] of Object.entries({memberIdea:'회원 아이디어',processIdea:'프로세스 아이디어',curriculum:'프로세스 훈련'})){
    const m=Detail.model({item},{[key]:true});
    assert.equal(m.source,label);
    assert.deepEqual(m.facts.map(x=>x.value),['12분','12m']);
    assert.deepEqual(Object.values(m.panels).map(rows=>rows[0].text),['진행','지도','발전']);
  }
  for(const c of require('../studio/community-clubs').catalog){
    assert.equal(c.minutes,require('../studio/club-training/'+c.code+'.json').minutes);
  }
});

test('every letter and FIFA exercise displays its written space, player setup and duration',()=>{
  for (const folder of ['packs','fifa-packs']){
    const rows=require('../studio/'+folder+'/index.json').sessions;
    for(const s of rows){
      const file=folder==='packs'?String(s.n).padStart(2,'0'):s.id;
      const item=require('../studio/'+folder+'/'+file+'.json').drills[0];
      for(const t of item.trainings){
        const model=Detail.model({item:{trainings:[t]}});
        const facts=Object.fromEntries(model.facts.map(f=>[f.label,f.value]));
        const written=t.setup||t.method;
        assert.ok(facts['훈련 인원']&&written.includes(facts['훈련 인원']),t.name);
        assert.ok(facts['훈련 공간']&&written.includes(facts['훈련 공간']),t.name);
        assert.equal(facts['훈련 시간'],t.minutes+'분');
      }
    }
  }
});

const Practices=require('../studio/community-practices');
const practices=require('../studio/idea-practices.json');
const Field=require('../studio/community-field');
test('Process ideas are self-contained and searchable across phases and player counts',()=>{
  assert.equal(practices.length,75);
  const first=practices[0];
  const mixed=practices.concat(first,{...first,id:'repost',method:'  '+first.method});
  assert.deepEqual(Practices.unique(mixed),practices);
  assert.equal(new Set(practices.map(p=>p.title)).size,75);
  const existing=new Set(index.sessions.flatMap(s=>s.trainings.map(t=>t.name)));
  for(const s of require('../studio/fifa-packs/index.json').sessions){
    for(const t of require('../studio/fifa-packs/'+s.id+'.json').drills[0].trainings)existing.add(t.name);
  }
  for(const c of require('../studio/community-clubs').catalog)existing.add(c.title);
  assert.ok(practices.every(r=>!existing.has(r.title)));
  const match=q=>Practices.matches(practices,q,TX,Field);
  assert.deepEqual(match('5v2 8v5').map(x=>x.r.id),['practice-002']);
  assert.ok(match('빌드업').length>=2);
  assert.ok(match('13명').every(x=>x.meta.min===13));
  for(const {r,meta} of match('')){
    assert.equal(meta.min,r.players);
    assert.ok(meta.ages.length&&meta.topics.length);
    const post=Practices.post(r,TX), model=Detail.model(post,post);
    assert.equal(model.source,'프로세스 아이디어');
    assert.equal(model.author,'프로세스');
    assert.equal(model.facts.length,4);
    assert.match(r.question,/\?$/);
    assert.ok([r.setup,r.task,r.method,r.question,r.success,r.prog,r.timing].every(Boolean));
    assert.deepEqual(model.panels.coaching.map(x=>x.text),[r.question,r.success]);
    assert.ok(model.panels.progressions.length);
    assert.doesNotMatch(JSON.stringify(post.item),/https?:|instagram|@/i);
    assert.equal(Practices.thumbnail(r),'training-thumbs/'+r.id+'.webp');
    assert.equal(+r.timing.match(/^\d+/)[0]*+r.timing.match(/(\d+)회/)[1],r.minutes);
  }
});
test('the first two arrows remain readable on all diagrams and shirt numbers match',()=>{
  for(const r of practices){
    const snap=Practices.board(r.board);
    assert.ok(snap.drawings.some(x=>x.dash),r.id);
    assert.equal(snap.players.length,r.players);
    assert.equal(new Set(snap.players.map(p=>p.num)).size,r.players);
    assert.ok(snap.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
    for(const l of snap.drawings.filter(x=>x.dash).slice(0,2)){
      const [a,b]=l.pts, u=b.x-a.x,v=b.y-a.y;
      for(const z of snap.players){
        const t=((z.x-a.x)*u+(z.y-a.y)*v)/(u*u+v*v);
        if(t>0.05&&t<0.95)assert.ok(Math.hypot(z.x-a.x-t*u,z.y-a.y-t*v)>=25,r.id);
      }
    }
  }
});

test('all thumbnail files were rendered as 720 by 450 Studio boards',()=>{
  const ids=practices.map(r=>r.id).concat(require('../studio/community-clubs').catalog.map(c=>c.code));
  for(const id of ids){
    const data=require('node:fs').readFileSync(require.resolve('../studio/training-thumbs/'+id+'.webp'));
    const codec=data.toString('ascii',8,16);
    assert.match(codec,/^WEBPVP8[X ]$/,id);
    const extended=codec.endsWith('X');
    assert.equal(extended?data.readUIntLE(24,3)+1:data.readUInt16LE(26)&16383,720,id);
    assert.equal(extended?data.readUIntLE(27,3)+1:data.readUInt16LE(28)&16383,450,id);
    assert.ok(data.length>2000,id);
  }
});

test('every idea has one category, an editable timeline and a complete vault round trip',()=>{
  const Import=require('../studio/board-vault-import');
  assert.deepEqual(new Set(practices.map(r=>r.kind)),new Set(Practices.kinds));
  assert.equal(new Set(practices.map(r=>r.purpose)).size,practices.length);
  for(const r of practices){
    const post=Practices.post(r,TX);
    const {frames,snap}=post.item;
    assert.equal(post.item.overview,r.purpose);
    assert.ok(Detail.model(post,post).panels.description.some(x=>x.label==='훈련 목적'&&x.text===r.purpose));
    assert.ok(frames.length>=5,r.id);
    assert.deepEqual(snap,frames[0].snap);
    assert.ok(frames.some(f=>f.snap.ball && Math.hypot(f.snap.ball.x-snap.ball.x,f.snap.ball.y-snap.ball.y)>60),r.id);
    assert.ok(frames.some(f=>f.snap.players.some((p,i)=>Math.hypot(p.x-snap.players[i].x,p.y-snap.players[i].y)>40)),r.id);
    for(const f of frames){
      assert.ok(f.cap&&f.dur>0);
      assert.equal(f.snap.players.length,r.players);
      assert.ok(!f.snap.drawings.some(l=>l.dash));
      if(f.snap.ball)assert.ok(Number.isFinite(f.snap.ball.x+f.snap.ball.y));
      for(const [i,p] of f.snap.players.entries()){
        assert.equal(p.id,snap.players[i].id);
        assert.ok(p.x>=185&&p.x<=925&&p.y>=143&&p.y<=599,r.id);
        for(const q of f.snap.players.slice(i+1))assert.ok(Math.hypot(q.x-p.x,q.y-p.y)>47,r.id);
      }
    }
    const pack=Import.cleanPack({type:'process-studio-drillpack',drills:[Practices.vaultItem(post.item)]});
    const [copy]=pack.drills;
    assert.deepEqual(copy.frames,frames);
    assert.equal(copy.trainings[0].overview,r.purpose);
    assert.ok(copy.method.includes(r.method)&&copy.method.includes(r.purpose)&&copy.method.includes(r.setup));
    assert.ok(copy.coaching.includes(r.question)&&copy.coaching.includes(r.success));
    assert.equal(copy.roster.field+copy.roster.gk,r.players);
    assert.equal(copy.roster.gk,r.board.keepers?.length||0);
    assert.equal(post.item.method,r.method);
  }
});
