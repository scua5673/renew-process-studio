const {test}=require('node:test');
const assert=require('node:assert/strict');
const Ideas=require('../studio/community-ideas');
const Clubs=require('../studio/community-clubs');
const TX=require('../studio/community-tax');
const Detail=require('../studio/community-detail');
const Sections=require('../studio/community-sections');
test('130 curated ideas share existing club drills, with distinct IDs, approved texts and every section',()=>{
  const list=Ideas.clubIdeas('',TX);
  assert.equal(Sections.initial('?ideas=clubs','field'),'ideas');
  assert.equal(list.length,130);
  assert.equal(new Set(list.map(item=>item.club.code)).size,130);
  assert.equal(list.filter(item=>item.r.kind==='론도').length,57);
  assert.deepEqual(Ideas.clubIdeas('노팅엄 포레스트 4v4+1 빌드업',TX).map(v=>v.club.code),['PS024']);
  const methods=new Set();
  for(const [index,{club:c}] of list.entries()){
    assert.equal(c.ideaOrder,index+1);
    const d=require('../studio/club-training/'+c.code+'.json');
    const post={...Clubs.asPost(c,d),processIdea:true};
    const info=Detail.model(post,post);
    assert.equal(info.source,'프로세스 아이디어');
    assert.equal(post.id,'club-'+c.code);
    assert.equal(post.item.trainings.length,d.trainings?.length||1);
    assert.ok(post.item.trainings.every(t=>t.frames.length>1&&t.frames.every(f=>f.snap.players.length===c.players)));
    const body=info.panels.post[0].text;
    assert.ok(body.includes(d.method)&&body.includes(d.coaching)&&body.includes(d.prog),c.code);
    assert.match(body,/우리 팀의 인원과 수준에 맞게 훈련을 직접 설계해 보세요\.\s+영상 출처 · .+ 유튜브/);
    methods.add(d.method);
  }
  assert.equal(methods.size,130);
});
