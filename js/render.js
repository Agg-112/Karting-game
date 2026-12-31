// Rendu WebGL Three.js, scènes procédurales, compatible avec file:// (script classique local).
var Render = (function () {
  'use strict';
  var T, renderer, scene, camera, cameraGroup, kart, sun, brakeMaterial, wheelMeshes=[], wheelSteerGroups=[], wheelSpinGroups=[], clock=0, canvas, hud, minimap, ctxMini;
  var trackGroup, world, onboard=false, started=false, paused=false, particles=[], smokeClock=0;
  var camPos, lookPos, smoothHeading=0,marks=[],markIndex=0,smoke=[],smokeGeo,smokeMat;
  function mat(color, roughness){return new T.MeshStandardMaterial({color:color, roughness:roughness===undefined?.82:roughness});}
  function vec(p,y){return new T.Vector3(p.x,y,-p.y);}
  function mesh(geo, material, parent, x,y,z){var m=new T.Mesh(geo,material);m.position.set(x||0,y||0,z||0);parent.add(m);return m;}
  function configureTexture(texture, repeat){
    texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(repeat,repeat);texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;return texture;
  }
  function surfaceTextures(kind){
    var size=256,data=new Uint8Array(size*size*4),seed=kind==='grass'?9187:(kind==='rubber'?771:12345);
    function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
    function byte(value){return Math.max(0,Math.min(255,Math.round(value)));}
    for(var y=0;y<size;y++)for(var x=0;x<size;x++){
      var i=(y*size+x)*4,grain=(random()-.5)*(kind==='grass'?46:(kind==='rubber'?14:36)),speck=random()>(kind==='grass'?.965:.985)?24:0;
      if(kind==='grass'){data[i]=byte(64+grain*.42+speck*.3);data[i+1]=byte(116+grain+speck);data[i+2]=byte(50+grain*.35+speck*.25);}
      else if(kind==='rubber'){data[i]=data[i+1]=data[i+2]=byte(24+grain+speck*.25);}
      else{var value=64+grain+speck;data[i]=byte(value-4);data[i+1]=byte(value-2);data[i+2]=byte(value);}
      data[i+3]=255;
    }
    var map=configureTexture(new T.DataTexture(data,size,size,T.RGBAFormat),1),bump=configureTexture(new T.DataTexture(data,size,size,T.RGBAFormat),1);
    map.colorSpace=T.SRGBColorSpace;bump.colorSpace=T.NoColorSpace;map.needsUpdate=bump.needsUpdate=true;return{map:map,bump:bump};
  }
  function cloneSurface(textures, repeat){
    var map=configureTexture(textures.map.clone(),repeat),bump=configureTexture(textures.bump.clone(),repeat);map.needsUpdate=bump.needsUpdate=true;return{map:map,bump:bump};
  }
  function init(el){
    T=THREE;camPos=new T.Vector3();lookPos=new T.Vector3(); canvas=el; hud=document.getElementById('hud'); minimap=document.getElementById('map');ctxMini=minimap.getContext('2d');
    try {renderer=new T.WebGLRenderer({canvas:el,antialias:true,alpha:false,powerPreference:'high-performance'});} catch(e){document.getElementById('fatal').hidden=false;throw e;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)); renderer.setSize(innerWidth,innerHeight,false);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap; renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
    scene=new T.Scene();scene.background=new T.Color('#a8d9ed');scene.fog=new T.Fog('#a8d9ed',170,430);
    camera=new T.PerspectiveCamera(66,innerWidth/innerHeight,.1,700);
    scene.add(new T.HemisphereLight(0xe6f4ff,0x556346,1.55));
    sun=new T.DirectionalLight(0xffedcf,3.2);sun.position.set(-45,90,55);sun.castShadow=true;sun.shadow.mapSize.set(3072,3072);sun.shadow.camera.left=-60;sun.shadow.camera.right=60;sun.shadow.camera.top=60;sun.shadow.camera.bottom=-60;sun.shadow.camera.near=1;sun.shadow.camera.far=260;sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00025;sun.shadow.normalBias=.025;scene.add(sun);scene.add(sun.target);
    window.addEventListener('resize',resize);
  }
  function resize(){if(!renderer)return;renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
  function makeTrack(track){
    trackGroup=new T.Group();scene.add(trackGroup);
    var grassSurfaces=surfaceTextures('grass'),grassMaterial=new T.MeshStandardMaterial({color:'#ffffff',map:grassSurfaces.map,bumpMap:grassSurfaces.bump,bumpScale:.035,roughness:1});
    configureTexture(grassMaterial.map,520);configureTexture(grassMaterial.bumpMap,520);
    var grass=mesh(new T.PlaneGeometry(2600,2600),grassMaterial,trackGroup,0,-.12,0);grass.name='grass-ground';grass.rotation.x=-Math.PI/2;grass.receiveShadow=true;
    var asphaltSurfaces=surfaceTextures('asphalt'),asphalt=new T.MeshStandardMaterial({color:'#ffffff',map:asphaltSurfaces.map,bumpMap:asphaltSurfaces.bump,bumpScale:.028,roughness:.94});
    var curbA=mat('#e7e4d9',.72),curbR=mat('#d94a3d',.72),white=mat('#f2eee1',.82);curbA.side=curbR.side=T.DoubleSide;
    var n=track.count, positions=[], indices=[], curbs=[], lines=[];
    function strip(lo,hi,arr,step){for(var i=0;i<=n;i++){var p=track.pointAt(i*track.length/n),lx=-Math.sin(p.heading),ly=Math.cos(p.heading);arr.push(p.x+lx*lo,.025,-p.y-ly*lo,p.x+lx*hi,.025,-p.y-ly*hi);}}
    strip(-track.halfWidth,track.halfWidth,positions);
    for(var j=0;j<n;j++){var a=j*2,b=a+1,c=a+2,d=a+3;indices.push(a,c,b,b,c,d);}
    var roadUV=[];for(var u=0;u<=n;u++){var v=u*track.length/n/4;roadUV.push(0,v,track.halfWidth*2/4,v);}
    var geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(roadUV,2));geo.setIndex(indices);geo.computeVertexNormals();var road=mesh(geo,asphalt,trackGroup);road.name='asphalt';road.receiveShadow=true;
    function band(inner,outer,offset,material){var arr=[],ids=[];for(var i=0;i<=n;i++){var p=track.pointAt(i*track.length/n),lx=-Math.sin(p.heading),ly=Math.cos(p.heading);arr.push(p.x+lx*inner,.04,-p.y-ly*inner,p.x+lx*outer,.04,-p.y-ly*outer);}for(var k=0;k<n;k++){var a=k*2;ids.push(a,a+2,a+1,a+1,a+2,a+3);}var g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.setIndex(ids);g.computeVertexNormals();mesh(g,material,trackGroup);}
    var curbInner=track.halfWidth-.30,curbOuter=track.halfWidth,lineInner=track.halfWidth-.40,lineOuter=track.halfWidth-.30;
    band(curbInner,curbOuter,0,curbA);band(-curbOuter,-curbInner,0,curbA);
    function alternatingBands(material,red){
      var arr=[],ids=[];
      for(var side of [-1,1]){
        var inner=side*curbInner,outer=side*curbOuter;
        for(var i=0;i<n;i++){
          var block=Math.floor((i+.5)*track.length/n/4)%2,active=side>0?block===(red?0:1):block===(red?1:0);if(!active)continue;
          for(var k=i;k<=i+1;k++){
            var p=track.pointAt(k*track.length/n),lx=-Math.sin(p.heading),ly=Math.cos(p.heading),cross=[[inner,.04],[inner,.085],[outer,.085],[outer,.04]];
            for(var j=0;j<4;j++)arr.push(p.x+lx*cross[j][0],cross[j][1],-p.y-ly*cross[j][0]);
          }
          var base=arr.length/3-8;for(var j=0;j<3;j++){var a=base+j,b=base+j+1,c=base+4+j,d=base+4+j+1;ids.push(a,c,b,b,c,d);}
        }
      }
      var g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.setIndex(ids);g.computeVertexNormals();var curb=mesh(g,material,trackGroup);curb.name='curb-alternating';curb.castShadow=true;curb.receiveShadow=true;
    }
    alternatingBands(curbR,true);alternatingBands(curbA,false);
    function runoffBands(material,parity){
      var arr=[],uv=[],ids=[];
      for(var side of [-1,1]){
        var inner=side*track.halfWidth,outer=side*track.wallDist;
        for(var i=0;i<n;i++){
          var block=Math.floor((i+.5)*track.length/n/8)%2,active=side>0?block===parity:block!==parity;if(!active)continue;
          for(var k=i;k<=i+1;k++){
            var s=k*track.length/n,p=track.pointAt(s),lx=-Math.sin(p.heading),ly=Math.cos(p.heading);
            arr.push(p.x+lx*inner,.008,-p.y-ly*inner,p.x+lx*outer,.008,-p.y-ly*outer);uv.push(Math.abs(inner)/5,s/5,Math.abs(outer)/5,s/5);
          }
          var a=arr.length/3-4;ids.push(a,a+2,a+1,a+1,a+2,a+3);
        }
      }
      var g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeVertexNormals();var runoff=mesh(g,material,trackGroup);runoff.name='runoff-alternating';runoff.receiveShadow=true;
    }
    var runoffA=cloneSurface(grassSurfaces,1),runoffB=cloneSurface(grassSurfaces,1);
    runoffBands(new T.MeshStandardMaterial({color:'#ffffff',map:runoffA.map,bumpMap:runoffA.bump,bumpScale:.025,roughness:1,side:T.DoubleSide}),0);
    runoffBands(new T.MeshStandardMaterial({color:'#c8d6b8',map:runoffB.map,bumpMap:runoffB.bump,bumpScale:.025,roughness:1,side:T.DoubleSide}),1);
    band(lineInner,lineOuter,0,white);band(-lineOuter,-lineInner,0,white);
    // Mur de pneus procédural, instancing léger.
    var tube=track.tireHeight/6;
    var tireGeos=[-1,0,1].map(function(level){var g=new T.TorusGeometry(track.tireRadius-tube,tube,8,12);g.translate(0,0,level*track.tireHeight/3);return g;});
    var linerGeo=new T.CylinderGeometry(track.tireRadius*.36,track.tireRadius*.36,track.tireHeight*.98,16,1,true);linerGeo.rotateX(Math.PI/2);
    var tireMats=[mat('#202326',.94),mat('#a83932',.94),mat('#e4e2d9',.94)],linerMat=mat('#141619',.96);
    var count=Math.ceil(track.length/2.3);
    function tireInstance(geo,material,name){var im=new T.InstancedMesh(geo,material,count*2);im.name=name;im.castShadow=true;im.receiveShadow=true;trackGroup.add(im);return im;}
    var stacks=tireMats.map(function(m){return tireGeos.map(function(g){return tireInstance(g,m,'tire-stack');});});
    var liner=tireInstance(linerGeo,linerMat,'tire-liner'),dummy=new T.Object3D(),counts=[0,0,0],linerCount=0;
    for(var q=0;q<count;q++){var ss=q*track.length/count,p=track.pointAt(ss),lx=-Math.sin(p.heading),ly=Math.cos(p.heading);for(var side of [-1,1]){dummy.position.set(p.x+lx*side*(track.wallDist+track.tireRadius),track.tireHeight/2+.03,-(p.y+ly*side*(track.wallDist+track.tireRadius)));dummy.rotation.set(Math.PI/2,0,-p.heading);dummy.updateMatrix();var colorIndex=q%11===0?1:(q%11===1?2:0),index=counts[colorIndex]++;for(var level=0;level<3;level++)stacks[colorIndex][level].setMatrixAt(index,dummy.matrix);liner.setMatrixAt(linerCount++,dummy.matrix);}}
    stacks.forEach(function(group,color){group.forEach(function(im){im.count=counts[color];im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere();});});
    liner.count=linerCount;liner.instanceMatrix.needsUpdate=true;liner.computeBoundingSphere();
    // ligne de départ damier en bandes au sol.
    var start=track.pointAt(0), leftX=-Math.sin(start.heading),leftY=Math.cos(start.heading);
    for(var c=0;c<12;c++){var a=-track.halfWidth+c*2*track.halfWidth/12,b=a+2*track.halfWidth/12;var pa=[start.x+leftX*a,.052,-start.y-leftY*a],pb=[start.x+leftX*b,.052,-start.y-leftY*b];var tangent=track.pointAt(.9);var dx=tangent.x-start.x,dz=-(tangent.y-start.y);var shape=new T.BufferGeometry();shape.setAttribute('position',new T.Float32BufferAttribute([...pa,...pb,pa[0]+dx,.052,pa[2]+dz,pb[0]+dx,.052,pb[2]+dz],3));shape.setIndex([0,2,1,1,2,3]);shape.computeVertexNormals();mesh(shape,mat(c%2?'#222426':'#faf8ed'),trackGroup);}
    // Arbres instanciés déterministes dans le paysage — localisés selon la piste, jamais caméra.
    var trunkG=new T.CylinderGeometry(.13,.23,2.5,10,3),trunkM=mat('#5a3d2c',.95);
    var coneGeos=[new T.ConeGeometry(1.45,2.1,16,2),new T.ConeGeometry(1.18,1.9,16,2),new T.ConeGeometry(.90,1.7,16,2),new T.ConeGeometry(.58,1.4,16,2)];
    var crownGeos=[new T.IcosahedronGeometry(1.15,1),new T.IcosahedronGeometry(.95,1),new T.IcosahedronGeometry(.78,1)];
    var treeCapacity=Math.ceil(track.length/13)*2+2;
    function treeInstance(geo,material,name){var im=new T.InstancedMesh(geo,material,treeCapacity);im.name=name;im.castShadow=true;im.receiveShadow=true;trackGroup.add(im);return im;}
    var trunks=treeInstance(trunkG,trunkM,'tree-trunk');
    var conifers=coneGeos.map(function(g){return treeInstance(g,new T.MeshStandardMaterial({color:'#ffffff',roughness:.92}),'tree-conifer');});
    var crowns=crownGeos.map(function(g){return treeInstance(g,new T.MeshStandardMaterial({color:'#ffffff',roughness:.90}),'tree-crown');});
    var trunkCount=0,coniferCounts=[0,0,0,0],crownCounts=[0,0,0],palette=['#214f2d','#2f6338','#3d7240','#274f31','#4a7c45'].map(function(c){return new T.Color(c);});
    for(var z=0;z<track.length;z+=13){
      var pp=track.pointAt(z),lx=-Math.sin(pp.heading),ly=Math.cos(pp.heading),row=Math.floor(z/13);
      for(var side of [-1,1]){
        var sideIndex=side>0?1:0,offset=12+((row*17+sideIndex*3)%12),scale=.78+((row*7+sideIndex*2)%6)*.07,bx=pp.x+lx*side*offset,bz=-(pp.y+ly*side*offset),broad=(row*2+sideIndex)%5===0;
        dummy.rotation.set(0,(row*13+sideIndex)%6,0);dummy.scale.setScalar(scale);dummy.position.set(bx,1.25*scale,bz);dummy.updateMatrix();trunks.setMatrixAt(trunkCount++,dummy.matrix);
        if(broad){
          var crownOffsets=[[.35,3.0,0],[-.45,3.55,.25],[.15,4.15,-.2]];
          for(var level=0;level<3;level++){var co=crownOffsets[level];dummy.position.set(bx+co[0]*scale,co[1]*scale,bz+co[2]*scale);dummy.updateMatrix();var ci=crownCounts[level]++;crowns[level].setMatrixAt(ci,dummy.matrix);crowns[level].setColorAt(ci,palette[(row+level+sideIndex)%palette.length]);}
        }else{
          var heights=[2.2,3.25,4.15,4.95];
          for(var level=0;level<4;level++){dummy.position.set(bx,heights[level]*scale,bz);dummy.updateMatrix();var ci=coniferCounts[level]++;conifers[level].setMatrixAt(ci,dummy.matrix);conifers[level].setColorAt(ci,palette[(row+level+sideIndex)%palette.length]);}
        }
      }
    }
    function finishTree(im,count){im.count=count;im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;im.computeBoundingSphere();}
    finishTree(trunks,trunkCount);conifers.forEach(function(im,i){finishTree(im,coniferCounts[i]);});crowns.forEach(function(im,i){finishTree(im,crownCounts[i]);});
    // Tribunes près de la ligne, géométrie statique simple.
    for(var side of [-1,1]){var p=track.pointAt(28),lx=-Math.sin(p.heading),ly=Math.cos(p.heading),x=p.x+lx*side*13,z=-(p.y+ly*side*13);var stand=mesh(new T.BoxGeometry(19,3.3,5),mat('#65717a'),trackGroup,x,1.7,z);stand.rotation.y=-p.heading;stand.castShadow=true;for(var r=0;r<3;r++){var bench=mesh(new T.BoxGeometry(17,.18,.7),mat(['#d8aa50','#e2e0d7','#456e91'][r]),trackGroup,x,.8+r*.68,z-side*(r*.65));bench.rotation.y=-p.heading;}}
    trackGroup.traverse(function(o){if(o.isMesh)o.receiveShadow=true;});
  }
  function makeKart(){kart=new T.Group();scene.add(kart);var red=mat('#cf3b32',.36),black=mat('#17191b'),rubber=mat('#101214'),metal=mat('#b5b8b4',.3),suit=mat('#244c74'),visor=mat('#a9d8df',.22);
    brakeMaterial=new T.MeshStandardMaterial({color:'#7f110d',emissive:'#ff2a18',emissiveIntensity:0,roughness:.35});
    mesh(new T.BoxGeometry(1.45,.14,.82),red,kart,-.05,.28,0).castShadow=true;
    mesh(new T.BoxGeometry(.7,.13,1.55),mat('#262a2b'),kart,-.52,.22,0);
    mesh(new T.BoxGeometry(.42,.33,.45),metal,kart,-.55,.46,.15);mesh(new T.CylinderGeometry(.08,.11,.34,10),metal,kart,-.52,.65,.16);
    mesh(new T.BoxGeometry(.48,.48,.12),black,kart,.05,.48,0);mesh(new T.BoxGeometry(.38,.47,.28),suit,kart,.05,.76,0);
    var head=mesh(new T.SphereGeometry(.22,16,12),mat('#f1f0e7'),kart,.12,1.12,0);head.scale.set(.9,1,1);
    mesh(new T.BoxGeometry(.26,.12,.35),visor,kart,.29,1.15,0);
    var steering=mesh(new T.TorusGeometry(.24,.025,8,20),black,kart,.48,.67,0);steering.rotation.y=Math.PI/2;steering.rotation.x=.36;
    wheelMeshes=[];wheelSteerGroups=[];wheelSpinGroups=[];
    var tireGeo=new T.CylinderGeometry(Physics.KART.wheelRadius,Physics.KART.wheelRadius,.18,16);tireGeo.rotateX(Math.PI/2); // l’axe natif Y devient l’axe latéral Z du kart
    var hubGeo=new T.CylinderGeometry(Physics.KART.wheelRadius*.45,Physics.KART.wheelRadius*.45,.19,12);hubGeo.rotateX(Math.PI/2);
    for(var axle of [{x:Physics.KART.a,half:Physics.KART.halfTrackFront},{x:-Physics.KART.b,half:Physics.KART.halfTrackRear}])for(var side of [-1,1]){var steerGroup=new T.Group();steerGroup.position.set(axle.x,Physics.KART.wheelRadius+.02,side*axle.half);kart.add(steerGroup);var spinGroup=new T.Group();steerGroup.add(spinGroup);var wh=mesh(tireGeo,rubber,spinGroup,0,0,0);wh.castShadow=true;wheelMeshes.push(wh);mesh(hubGeo,metal,spinGroup,0,0,0);wheelSteerGroups.push(steerGroup);wheelSpinGroups.push(spinGroup);}
    mesh(new T.BoxGeometry(.12,.1,1.72),metal,kart,.72,.27,0);
    var brakeLight=mesh(new T.BoxGeometry(.05,.12,.32),brakeMaterial,kart,-.79,.46,0);brakeLight.name='brake-light';
    kart.traverse(function(o){if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    // Pools circulaires : marques/smoke réutilisés, sans allocations pendant la course.
    var markMat=new T.MeshBasicMaterial({color:0x17191b,transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide});
    var markGeo=new T.CircleGeometry(.14,10);markGeo.rotateX(-Math.PI/2);marks=[];
    for(var m=0;m<40;m++){var mark=mesh(markGeo,markMat,scene,0,-50,0);mark.visible=false;marks.push(mark);}
    smokeMat=new T.MeshBasicMaterial({color:0xd9e0df,transparent:true,opacity:.22,depthWrite:false});
    smokeGeo=new T.SphereGeometry(.18,7,5);smoke=[];
    for(var z=0;z<18;z++){var puff=mesh(smokeGeo,smokeMat.clone(),scene,0,-50,0);puff.visible=false;smoke.push({mesh:puff,life:0});}
  }
  function drawMap(track,st){var w=minimap.width,h=minimap.height;ctxMini.clearRect(0,0,w,h);ctxMini.fillStyle='rgba(9,22,26,.78)';ctxMini.fillRect(0,0,w,h);var pts=track.pts, minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;for(var p of pts){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}var scale=Math.min((w-24)/(maxX-minX),(h-24)/(maxY-minY));ctxMini.beginPath();pts.forEach((p,i)=>{var x=12+(p.x-minX)*scale,y=h-12-(p.y-minY)*scale;i?ctxMini.lineTo(x,y):ctxMini.moveTo(x,y);});ctxMini.closePath();ctxMini.strokeStyle='#bdc2a9';ctxMini.lineWidth=5;ctxMini.stroke();var x=12+(st.x-minX)*scale,y=h-12-(st.y-minY)*scale;ctxMini.fillStyle='#ff5e4d';ctxMini.beginPath();ctxMini.arc(x,y,4,0,Math.PI*2);ctxMini.fill();}
  function updateHUD(st,timing,opts){document.getElementById('speed').textContent=String(Math.round(Math.hypot(st.u,st.v)*3.6)).padStart(3,'0');document.getElementById('rpm').style.width=Math.min(100,st.rpm/Physics.KART.maxRPM*100)+'%';document.getElementById('rpm-num').textContent=Math.round(st.rpm)+' tr/min';document.getElementById('lap').textContent=timing.lap;document.getElementById('chrono').textContent=fmt(timing.time);document.getElementById('last').textContent=fmt(timing.last);document.getElementById('best').textContent=fmt(timing.best);var invalid=document.getElementById('invalid');if(invalid)invalid.classList.toggle('show',timing.invalid);document.getElementById('offtrack').classList.toggle('show',st.offTrack);document.getElementById('paused').classList.toggle('show',opts.paused);document.getElementById('start').classList.toggle('show',!opts.started);document.getElementById('cam-label').textContent=onboard?'CAMÉRA EMBARQUÉE':'CAMÉRA POURSUITE';drawMap(opts.track,st);}
  function fmt(t){if(!Number.isFinite(t))return'--:--.---';var m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(3);}
  function effects(st,dt){
    for(var i=0;i<smoke.length;i++){var p=smoke[i];if(p.life>0){p.life-=dt;if(p.life<=0)p.mesh.visible=false;else{p.mesh.material.opacity=.24*p.life/.7;p.mesh.scale.setScalar(1+(0.7-p.life)*2);p.mesh.position.y+=dt*.55;}}}
    var K=Physics.KART;
    var slip=Math.max(Math.abs(st.wheelSlip[2]||0),Math.abs(st.wheelSlip[3]||0));
    if(slip>.22&&Math.hypot(st.u,st.v)>5){var back=0;for(var w=2;w<4;w++){var side=w===2?-K.halfTrackRear:K.halfTrackRear,wx=st.x-Math.cos(st.heading)*K.b-Math.sin(st.heading)*side,wy=st.y-Math.sin(st.heading)*K.b+Math.cos(st.heading)*side;var mk=marks[markIndex++%marks.length];mk.position.set(wx,.055,-wy);mk.rotation.y=-st.heading;mk.visible=true;}smokeClock+=dt;if(smokeClock>.075){smokeClock=0;var puff=smoke.find(function(q){return q.life<=0;});if(puff){puff.life=.7;puff.mesh.position.set(st.x-Math.cos(st.heading)*K.b,.18,-st.y+Math.sin(st.heading)*K.b);puff.mesh.scale.setScalar(.55);puff.mesh.material.opacity=.24;puff.mesh.visible=true;}}}
  }
  function render(st,track,timing,dt,opts){clock+=Math.min(dt,.05);smoothHeading+=((st.heading-smoothHeading+Math.PI*3)%(Math.PI*2)-Math.PI)*Math.min(1,dt*5);kart.position.set(st.x,0,-st.y);kart.rotation.y=st.heading;for(var i=0;i<4;i++){wheelSteerGroups[i].rotation.y=i<2?st.wheelSteer[i]:0;wheelSpinGroups[i].rotation.z-=st.u*dt/Physics.KART.wheelRadius;}
    if(onboard){camPos.set(st.x+Math.cos(st.heading)*.08,1.34,-st.y+Math.sin(st.heading)*.08);camera.position.lerp(camPos,.28);lookPos.set(st.x+Math.cos(st.heading)*18,1.18,-st.y-Math.sin(st.heading)*18);}
    else{var behind=8.2;camPos.set(st.x-Math.cos(smoothHeading)*behind,4.1,-st.y+Math.sin(smoothHeading)*behind);camera.position.lerp(camPos,Math.min(1,dt*4));lookPos.set(st.x+Math.cos(st.heading)*3,.8,-st.y-Math.sin(st.heading)*3);}
    sun.position.set(st.x-45,90,-st.y+55);sun.target.position.set(st.x,0,-st.y);sun.target.updateMatrixWorld();
    camera.lookAt(lookPos);effects(st,Math.min(dt,.05));updateHUD(st,timing,opts);brakeMaterial.emissiveIntensity=st.brakeCommand>0?1.8:0;renderer.render(scene,camera);
  }
  function setPaused(v){paused=v;var el=document.getElementById('paused');if(el)el.classList.toggle('show',v);}
  return {init:init,build:makeTrack,makeKart:makeKart,render:render,setPaused:setPaused,toggleCamera:function(){onboard=!onboard;}};
})();
