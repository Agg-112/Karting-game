var Tutorial=(function(){'use strict';
  function clamp(value,lo,hi){return value<lo?lo:(value>hi?hi:value);}
  function angleDelta(a,b){var d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d< -Math.PI)d+=Math.PI*2;return d;}
  function create(track,K,kartId){
    var N=track.count,center=track.pts,offsets=new Array(N).fill(0),positions=new Array(N),maxOffset=Math.min(4.2,Math.max(1,track.halfWidth-1.15));
    function rebuildPositions(){for(var i=0;i<N;i++){var p=center[i],lx=-Math.sin(p.heading),ly=Math.cos(p.heading);positions[i]={x:p.x+lx*offsets[i],y:p.y+ly*offsets[i]};}}
    rebuildPositions();
    for(var iteration=0;iteration<90;iteration++){
      for(var i=0;i<N;i++){
        var prev=positions[(i-1+N)%N],next=positions[(i+1)%N],p=center[i],lx=-Math.sin(p.heading),ly=Math.cos(p.heading);
        var desired=(prev.x+next.x)*.5-p.x,desiredY=(prev.y+next.y)*.5-p.y;
        var target=clamp(desired*lx+desiredY*ly,-maxOffset,maxOffset);
        offsets[i]+=(target-offsets[i])*.32;
      }
      rebuildPositions();
    }
    var line=positions.map(function(p){return{x:p.x,y:p.y};}),distances=new Array(N),headings=new Array(N),curvature=new Array(N),lengths=new Array(N);
    for(var i=0;i<N;i++){var next=(i+1)%N;distances[i]=Math.hypot(line[next].x-line[i].x,line[next].y-line[i].y);}
    for(var i=0;i<N;i++){var prev=(i-1+N)%N,next=(i+1)%N;headings[i]=Math.atan2(line[next].y-line[prev].y,line[next].x-line[prev].x);lengths[i]=Math.max(.01,(distances[prev]+distances[i])*.5);}
    for(var i=0;i<N;i++){var prev=(i-1+N)%N,next=(i+1)%N;curvature[i]=angleDelta(headings[prev],headings[next])/(lengths[prev]+lengths[i]);}
    for(var pass=0;pass<2;pass++){var smoothed=curvature.slice();for(var i=0;i<N;i++)smoothed[i]=curvature[(i-1+N)%N]*.25+curvature[i]*.5+curvature[(i+1)%N]*.25;curvature=smoothed;}
    var grip=K.gripScale||1,easy=K.maxRPM<=7000,latAccel=9.81*1.35*grip*(easy?.18:.26),brakeAccel=Math.min(K.brakeMax/K.mass*.9,9.81*1.5*grip*.9)*(easy?.88:1),accel=4*(K.powerScale||1)*210/K.mass;
    var topSpeed=K.maxRPM*K.topSpeedScale/(60*K.finalDrive)*2*Math.PI*K.wheelRadius*(easy?.9:.75),speeds=new Array(N);
    for(var i=0;i<N;i++)speeds[i]=clamp(Math.sqrt(latAccel/Math.max(Math.abs(curvature[i]),.0004)),3.5,topSpeed);
    for(var pass=0;pass<3;pass++)for(var i=N-1;i>=0;i--){var next=(i+1)%N;speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[next]*speeds[next]+2*brakeAccel*distances[i]));}
    for(var pass=0;pass<2;pass++)for(var i=0;i<N;i++){var next=(i+1)%N;speeds[next]=Math.min(speeds[next],Math.sqrt(speeds[i]*speeds[i]+2*accel*distances[i]));}
    for(var pass=0;pass<2;pass++)for(var i=N-1;i>=0;i--){var next=(i+1)%N;speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[next]*speeds[next]+2*brakeAccel*distances[i]));}
    function location(s){var wrapped=(s%track.length+track.length)%track.length,f=wrapped/track.length*N,i=Math.floor(f)%N;return{index:i,next:(i+1)%N,t:f-Math.floor(f)};}
    function pointAt(s){var l=location(s);return{x:line[l.index].x+(line[l.next].x-line[l.index].x)*l.t,y:line[l.index].y+(line[l.next].y-line[l.index].y)*l.t};}
    function speedAt(s){var l=location(s);return speeds[l.index]+(speeds[l.next]-speeds[l.index])*l.t;}
    var controlStep=0,heldSteer=0;
    function command(st){
      var speed=Math.hypot(st.u,st.v),lookahead=clamp(4+speed*.55,5,14),target=pointAt(st.s+lookahead),dx=target.x-st.x,dy=target.y-st.y,cosH=Math.cos(st.heading),sinH=Math.sin(st.heading);
      var localLeft=-dx*sinH+dy*cosH,delta=Math.atan2(2*(K.a+K.b)*localLeft,lookahead*lookahead),steer=clamp(delta*4.5-st.r*.08,-1,1),error=speedAt(st.s)-speed,throttle=0,brake=0;
      if(error<-.25)brake=clamp(-error*.55,0,1);else throttle=clamp(.12+error*.85,0,1);
      if(speed<1&&error>0)throttle=1;
      if(controlStep===0)heldSteer=Math.abs(steer)>.08?Math.sign(steer):0;controlStep=(controlStep+1)%6;
      return{throttle:throttle,brake:brake,lightBrake:0,reverse:0,steer:heldSteer};
    }
    return{line:line,speedProfile:speeds,curvature:curvature,kart:Object.assign({},K),kartId:kartId,pointAt:pointAt,speedAt:speedAt,command:command,params:{latAccel:latAccel,brakeAccel:brakeAccel,accel:accel,topSpeed:topSpeed,maxOffset:maxOffset}};
  }
  return{create:create};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Tutorial;
