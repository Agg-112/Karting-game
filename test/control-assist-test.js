// Binary key -> input -> physical yaw -> Three.js mapping; high-speed assist regression.
const assert=require('assert'), fs=require('fs'), vm=require('vm');
const Physics=require('../js/physics.js'), DT=1/120, K=Physics.KART;
const listeners={}; const box={window:{addEventListener:(n,f)=>listeners[n]=f}}; vm.createContext(box);vm.runInContext(fs.readFileSync(require.resolve('../js/input.js'),'utf8'),box);
box.Input.init({});listeners.keydown({key:'ArrowLeft',repeat:false,preventDefault(){}});assert.equal(box.Input.state().steer,1,'left arrow becomes positive steer');
const tr={length:1e9,count:5e8,halfWidth:1e6,wallDist:1e9,segment:2,pointAt:s=>({x:s,y:0,heading:0}),nearest:(x,y)=>({index:Math.floor(x/2),s:x,lateral:y,heading:0})};
const turn=Physics.createState(tr,0,0);turn.u=15;for(let i=0;i<60;i++)Physics.step(turn,{throttle:0,brake:0,reverse:0,steer:box.Input.state().steer},DT,tr);
assert(turn.heading>0&&turn.y>0,'left input yaws toward positive physics lateral/left');
// Smooth/negligible below 70 km/h: legacy steering bound/rate are unchanged at 60.
const low=Physics.createState(tr,0,0);low.u=60/3.6;const lowSpeed=low.u;Physics.step(low,{throttle:0,brake:0,reverse:0,steer:1},DT,tr);
assert(Math.abs(low.steer-Math.min(Math.min(K.maxSteer,K.gripSteer/(lowSpeed*lowSpeed)),K.steerRate*DT))<1e-12,'no assist below 70 km/h');
function scenario(speed,seq){const s=Physics.createState(tr,0,0);s.u=speed/3.6;s.rpm=s.u/(2*Math.PI*.14)*60*5.4;let yaw=0,lat=0;for(const [n,steer,throttle,brake] of seq)for(let i=0;i<n;i++){Physics.step(s,{throttle,brake,reverse:0,steer},DT,tr);yaw=Math.max(yaw,Math.abs(s.r));lat=Math.max(lat,Math.abs(s.y));}assert([s.u,s.v,s.r,s.heading,s.y].every(Number.isFinite));return{yaw,lat};}
const seqs=[[[60,1,1,0],[60,0,1,0]],[[60,1,1,0],[60,-1,1,0],[60,0,1,0]],[[24,1,1,0],[24,-1,1,0],[24,1,1,0],[24,-1,1,0],[24,0,0,0],[24,0,0,1]]];
let maxYaw=0,maxLat=0;for(const v of [90,100,110,117])for(const seq of seqs){const r=scenario(v,seq);maxYaw=Math.max(maxYaw,r.yaw);maxLat=Math.max(maxLat,r.lat);}
// Matched pre-fix reference cases: yaw 0.52 rad/s and 5.8 m lateral displacement.
assert(maxYaw<.27,`high-speed yaw ${maxYaw.toFixed(3)} < .27 rad/s`);assert(maxLat<2.5,`high-speed lateral displacement ${maxLat.toFixed(2)} < 2.5 m`);
console.log(`PASS left key chain; below-70 steering unchanged; 90-117 km/h taps/holds/countersteer/coast/brake finite. Matched high-speed envelope: yaw .52 -> ${maxYaw.toFixed(2)} rad/s; lateral 5.8 -> ${maxLat.toFixed(1)} m.`);
