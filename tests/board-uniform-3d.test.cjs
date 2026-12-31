'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {resolve}=require('../studio/motion/uniform.js');
const {apply}=require('../studio/team-uniform.js');
const {auto,PATS}=require('../studio/board-kit.js');
const teams=require('../studio/board-teams.js');
const project=require('../studio/motion/replay/open.js');

test('Every board strip, collar and team retains field/GK settings without modifying board data',()=>{
  for(const team of teams.KEYS){
    for(const [pat] of PATS){
      const state={},player={team};
      apply(state,team,{
        field:{main:'#132343',pat,accent:'#36abed',txt:'#ffaa22',trim:'#00ff00',collar:'polo',sleeve:'#e23abc',shorts:'#fffafa',socks:'#111111'},
        gk:{main:'#34aaee',pat,accent:'#000023',txt:'#003043',trim:'#ffffff',collar:'v',sleeve:'#fffeee',shorts:'#030503',socks:'#eeeeee'}
      });
      const before=structuredClone(state);
      assert.deepEqual(resolve(state,player,false),{
        color:'#132343',pattern:pat,accent:'#36abed',ink:'#ffaa22',trim:'#00ff00',collar:'polo',sleeve:'#e23abc',shorts:'#fffafa',sock:'#111111'
      });
      assert.deepEqual(resolve(state,player,true),{
        color:'#34aaee',pattern:pat,accent:'#000023',ink:'#003043',trim:'#ffffff',collar:'v',sleeve:'#fffeee',shorts:'#030503',sock:'#eeeeee'
      });
      assert.deepEqual(state,before)
    }
  }
});

test('Default strips use the board palette, legacy team keys and automatic lower kit',()=>{
  for(const team of [...teams.KEYS,'home','away']){
    for(const keeper of [false,true]){
      const key=team==='home'?'blue':team==='away'?'red':team;
      const shirt=(keeper?teams.GK:teams.COL)[key];
      const kit=resolve({},{team},keeper);
      assert.deepEqual([kit.color,kit.collar,kit.pattern,kit.shorts,kit.sock],[shirt,'crew','solid',auto('shorts',shirt),auto('socks',shirt)])
    }
  }
});

test('Player-specific kit takes priority. Bad kit inputs cannot introduce an external image or free text',()=>{
  const state={teamPattern:{blue:'diag'},teamColors:{blue:'#112266'},teamKit:{blue:{shorts:'#335577'}}};
  const a=resolve(state,{team:'blue',color:'#FFFFFF'},false);
  assert.deepEqual([a.color,a.pattern,a.shorts,a.ink],['#ffffff','solid','#335577','#101c34']);
  const b=resolve(state,{team:'blue',motion3d:{kit:4}},false);
  assert.deepEqual([b.color,b.pattern,b.shorts],['#ffbd16','solid','#335577']);
  const unsafe='url(https://invalid.example/ghost)';
  const bad=Object.fromEntries(['teamPattern','teamColors','teamTxtC','teamColor2'].map(k=>[k,{blue:unsafe}]));
  bad.teamKit={blue:{trim:unsafe,sleeve:unsafe,shorts:unsafe,socks:unsafe,collar:unsafe}};
  assert.deepEqual(resolve(bad,{team:'blue',motion3d:{kit:999},color:unsafe},false),resolve({},{team:'blue'},false))
});

test('Active and saved pages project separate uniforms. No linked or private data enters the replay',()=>{
  const players=[{team:'blue',x:90,y:345,id:2,num:14,pos:'CB',name:'private',photo:'private'},
    {team:'blue',x:70,y:366,id:3,num:16,pos:'GK',profile:'private'}];
  const snap={players,teamPattern:{blue:'v'},gkPattern:{blue:'chev'},teamKit:{blue:{name:'private',socks:'#444444'}}};
  const page={anim:{frames:[{snap},{snap}]}};
  const before=structuredClone(page);
  for(const live of [null,{players,teamPattern:{blue:'check'},gkPattern:{blue:'hoop'}}]){
    const film=project(page,0,live,1,{fifa:{len:105,wid:68}});
    assert.doesNotMatch(JSON.stringify(film),/private/);
    for(const {p} of film.frames){
      assert.deepEqual(p.map(a=>a[6].pattern),live?['check','hoop']:['v','chev']);
      assert.equal(p[0][6].sock,live?teams.COL.blue:'#444444')
    }
  }
  assert.deepEqual(page,before)
});
