const test=require('node:test'),assert=require('node:assert/strict');
const {faceBetween,openDisc}=require('../studio/board-motion-marks.js');
test('C gap takes the short turn without changing the saved keyframes or explicit tracking',()=>{
  const a=Object.freeze({dir:350,dirFix:1}),b=Object.freeze({dir:10,dirFix:1});
  const turn=(p,q,u)=>{const copy={...p};faceBetween(copy,p,q,u);return copy.dir};
  assert.equal(turn(a,b,.5),0);
  assert.equal(turn(b,a,.75),355);
  for(const key of ['shaper','coach','img','lookAt','dirBall'])assert.equal(turn({...a,[key]:true},b,.5),350);
  assert.equal(turn(a,{...b,dirBall:1},.5),350)
});
test('exportable face uses team fill and a white arc with a contrasting keyline',()=>{
  const nodes=[];
  openDisc({setAttribute(){},ownerDocument:{createElementNS(){return {setAttribute(k,v){this[k]=v}}}},appendChild(n){nodes.push(n)}},'#164fc5',90);
  assert.equal(nodes[0].fill,'#164fc5');
  assert.equal(nodes[2].stroke,'#fff');
  assert.equal(nodes[2].transform,'rotate(90)');
  assert.equal(nodes[2].d,nodes[1].d);
  assert.ok(nodes[2]['stroke-width']<nodes[1]['stroke-width']);
});
