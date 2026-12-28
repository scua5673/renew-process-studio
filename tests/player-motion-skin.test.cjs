'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../vendor/three/three.min.js');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

// Use the production geometry code, substituting only the canvas for the static
// kit textures. The vertex and world coordinate calculations are real Three.js.
const context = new Proxy({}, {get(target,key) {
  return target[key] || (() => ({addColorStop(){}}));
}});
const host = {window:{},document:{createElement:()=>({getContext:()=>context})}};
runInNewContext(readFileSync(require.resolve('../studio/motion/models.js'),'utf8'), host);
const renderer = {capabilities:{getMaxAnisotropy:()=>4}};

for(const compact of [false,true]) test('skin rotation preserves limb volume and standing height '+(compact?'on the pitch':'in the editor'),()=>{
  const lib=host.window.PSFootballModels(T,renderer,compact);
  for(const [i,height,weight] of [[1,168,62],[3,192,91]]){
    const p=lib.create(i,{height,weight,skin:2,kit:1,build:1,boot:1,hair:1},7);
    assert.ok(Math.abs(p.restHeight*p.body.scale.y-height/100)<1e-6);
    for(const limb of [...p.legs,...p.arms]){
      const src=limb.upper||limb.thigh, joint=limb.fore||limb.shin;
      const geo=src.children.find(m=>m.isMesh&&m.geometry.attributes.position.usage===T.DynamicDrawUsage).geometry;
      const {position,normal}=geo.attributes, original=position.array.slice();
      const rest=joint.quaternion.clone(),firstVersion=position.version;
      p.flex();
      assert.equal(position.version,firstVersion);
      joint.rotation.x=limb.fore?-1.56:1.48;
      p.flex();
      assert.ok(position.version>firstVersion);
      let changed=0;
      for(let n=0;n<position.count;n++){
        const a=new T.Vector3().fromArray(original,n*3), b=new T.Vector3().fromBufferAttribute(position,n);
        if(a.distanceTo(b)<1e-6)continue;
        changed++;
        assert.ok(Math.abs(a.distanceTo(joint.position)-b.distanceTo(joint.position))<1e-6);
        const length=new T.Vector3().fromBufferAttribute(normal,n).length();
        assert.ok(Math.abs(length-1)<1e-5);
      }
      assert.ok(changed>60);
      joint.quaternion.copy(rest);
      p.flex();
      assert.deepEqual(position.array,original);
    }
    lib.dispose(p.body);
  }
  lib.release();
})
