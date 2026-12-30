const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const box = { console, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
  window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {} },
  document: { getElementById(id) { return elements[id] || (elements[id] = { hidden: true, style: {}, classList: { toggle() {} }, textContent: '', width: 348, height: 234, getContext() { return ctx; } }); } },
};
const ctx = new Proxy({}, { get(o,k) { if (!(k in o)) o[k]=()=>{}; return o[k]; }, set(o,k,v) { o[k]=v; return true; } });
const elements = {};
let cameraSnapshot, rendered=0, sceneSnapshot;
vm.createContext(box);
for (const f of ['three.min.js','track-data.js','track.js','physics.js','render.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',f),'utf8'),box,{filename:f});
box.THREE.WebGLRenderer = class { constructor({canvas}) { this.domElement=canvas; this.shadowMap={}; } setPixelRatio(){} setSize(){} render(scene,camera){ rendered++; sceneSnapshot=scene; cameraSnapshot={camera,position:camera.position.clone(), direction:camera.getWorldDirection(new box.THREE.Vector3())}; } };
const canvas={style:{},getContext(){return null;}};
box.Render.init(canvas);
const track=box.Track.build(); box.Render.build(track); box.Render.makeKart();
let st=box.Physics.createState(track,10,0), timing={lap:1,time:0,last:null,best:null,invalid:false,started:true};
for(let i=0;i<600;i++) { box.Physics.step(st,{throttle:i<300?1:0,brake:0,reverse:0,steer:i%180<90?.3:-.3},1/120,track); box.Render.render(st,track,timing,1/60,{paused:false,started:true,track}); assert([st.x,st.y,st.u,st.v,st.r].every(Number.isFinite)); }
assert.equal(rendered,600); assert(cameraSnapshot && [cameraSnapshot.position.x,cameraSnapshot.position.y,cameraSnapshot.position.z].every(Number.isFinite));
// Chase camera should sit behind the kart and aim down-track, not back at its tail.
const p=track.pointAt(st.s), forward=new box.THREE.Vector3(Math.cos(st.heading),0,-Math.sin(st.heading));
const toKart=new box.THREE.Vector3(st.x-cameraSnapshot.position.x,0,-st.y-cameraSnapshot.position.z);
assert(toKart.dot(forward)>0,'chase camera is behind kart');
assert(cameraSnapshot.direction.dot(forward)>0.5,'camera looks forward along the track');
box.Render.toggleCamera(); box.Render.render(st,track,timing,1/60,{paused:true,started:true,track});
assert.equal(rendered,601);
// Vérifie l'ordre réel des groupes de roue : avant (+X, nez), puis arrière (-X, siège/pilote).
st=box.Physics.createState(track,10,0); st.u=15; st.wheelSteer=[.12,.18,0,0];
box.Render.render(st,track,timing,1/60,{paused:false,started:true,track});
const kart=sceneSnapshot.children.find(o=>o.isGroup&&o.children.some(c=>Math.abs(c.position.y-1.12)<1e-9));
assert(kart,'kart model found');
const K=box.Physics.KART;
const wheels=kart.children.filter(o=>o.isGroup&&o.children.length===1&&o.children[0].isGroup&&[K.a,-K.b].some(x=>Math.abs(o.position.x-x)<1e-9));
assert.equal(wheels.length,4);
const front=wheels.filter(o=>o.position.x>0), rear=wheels.filter(o=>o.position.x<0);
assert.equal(front.length,2); assert.equal(rear.length,2);
assert.deepEqual(front.map(o=>o.rotation.y),[.12,.18]); assert.deepEqual(rear.map(o=>o.rotation.y),[0,0]);
const T=box.THREE, camera=cameraSnapshot.camera;
// Place the actual Three.js chase camera at a reproducible straight-ahead pose.
st.x=0;st.y=0;st.heading=0;sceneSnapshot.children.find(o=>o===kart).position.set(0,0,0);kart.rotation.y=0;camera.position.set(-8,4,0);camera.lookAt(4,0,0);sceneSnapshot.updateMatrixWorld(true);camera.updateMatrixWorld(true);
const project=(v)=>v.project(camera);
const center=project(new T.Vector3(0,.55,0));
const left=project(new T.Vector3(0,.55,-.8));
assert(left.x<center.x,'kart left (+physics y) projects to the left side of the chase-camera screen');
const frontWheel=front[0];
const origin=frontWheel.getWorldPosition(new T.Vector3());
const direction=new T.Vector3(1,0,0).transformDirection(frontWheel.matrixWorld);
const steeredTip=origin.clone().add(direction);
const projectedOrigin=project(origin.clone()), projectedTip=project(steeredTip);
assert(projectedTip.x<projectedOrigin.x,'positive/left front-wheel steer points left on screen through real camera matrices');
console.log('PASS Three.js scene/camera: front-only steering at nose (+X), rear fixed, kart-left and steered-wheel-left projected left by camera matrices; 600 frames + camera toggle; stub WebGL (no rasterization).');
