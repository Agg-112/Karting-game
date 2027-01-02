// Rendu WebGL Three.js, scènes procédurales, compatible avec file:// (script classique local).
var Render = (function () {
  'use strict';
  var T, renderer, scene, camera, cameraGroup, kart, sun, brakeMaterial, wheelMeshes=[], wheelSteerGroups=[], wheelSpinGroups=[], clock=0, canvas, hud, minimap, ctxMini;
  var trackGroup, world, sky, sunDisc, steeringWheel, contactShadow, startLights=[], onboard=false, started=false, paused=false, particles=[], smokeClock=0;
  var camPos, lookPos, smoothHeading=0,marks=[],markIndex=0,smoke=[],smokeGeo,smokeMat;
  function mat(color, roughness){return new T.MeshStandardMaterial({color:color, roughness:roughness===undefined?.82:roughness});}
  function vec(p,y){return new T.Vector3(p.x,y,-p.y);}
  function mesh(geo, material, parent, x,y,z){var m=new T.Mesh(geo,material);m.position.set(x||0,y||0,z||0);parent.add(m);return m;}
  function configureTexture(texture, repeat){
    texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(repeat,repeat);texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;return texture;
  }
  function surfaceTextures(kind){
    var size=kind==='asphalt'?512:256,data=new Uint8Array(size*size*4),seed=kind==='grass'?9187:(kind==='rubber'?771:12345);
    function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
    function byte(value){return Math.max(0,Math.min(255,Math.round(value)));}
    for(var y=0;y<size;y++)for(var x=0;x<size;x++){
      var i=(y*size+x)*4,grain=(random()-.5)*(kind==='grass'?46:(kind==='rubber'?14:36)),speck=random()>(kind==='grass'?.965:.985)?24:0;
      if(kind==='grass'){data[i]=byte(64+grain*.42+speck*.3);data[i+1]=byte(116+grain+speck);data[i+2]=byte(50+grain*.35+speck*.25);}
      else if(kind==='rubber'){data[i]=data[i+1]=data[i+2]=byte(24+grain+speck*.25);}
      else{var value=60+grain+speck+Math.sin(x*.13)*2.5+Math.sin(y*.09)*2;data[i]=byte(value-4);data[i+1]=byte(value-2);data[i+2]=byte(value);}
      data[i+3]=255;
    }
    var map=configureTexture(new T.DataTexture(data,size,size,T.RGBAFormat),1),bump=configureTexture(new T.DataTexture(data,size,size,T.RGBAFormat),1);
    map.colorSpace=T.SRGBColorSpace;bump.colorSpace=T.NoColorSpace;map.needsUpdate=bump.needsUpdate=true;return{map:map,bump:bump};
  }
  function cloneSurface(textures, repeat){
    var map=configureTexture(textures.map.clone(),repeat),bump=configureTexture(textures.bump.clone(),repeat);map.needsUpdate=bump.needsUpdate=true;return{map:map,bump:bump};
  }
  function carbonTextures(){
    var size=64,data=new Uint8Array(size*size*4),seed=42;
    function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
    for(var y=0;y<size;y++)for(var x=0;x<size;x++){
      var i=(y*size+x)*4,weave=(Math.floor(x/4)+Math.floor(y/4))%2,value=(weave?38:22)+(random()-.5)*8;
      data[i]=Math.max(0,value-2);data[i+1]=Math.max(0,value);data[i+2]=Math.max(0,value+3);data[i+3]=255;
    }
    var map=configureTexture(new T.DataTexture(data,size,size,T.RGBAFormat),4),bump=configureTexture(new T.DataTexture(data,size,size,T.RGBAFormat),4);map.colorSpace=T.SRGBColorSpace;bump.colorSpace=T.NoColorSpace;map.needsUpdate=bump.needsUpdate=true;return{map:map,bump:bump};
  }
  function radialTexture(power){
    var size=64,data=new Uint8Array(size*size*4);
    for(var y=0;y<size;y++)for(var x=0;x<size;x++){
      var i=(y*size+x)*4,dx=(x+.5)/size*2-1,dy=(y+.5)/size*2-1,r=Math.min(1,Math.hypot(dx,dy)),alpha=Math.pow(1-r,power);
      data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(255*alpha);
    }
    var texture=new T.DataTexture(data,size,size,T.RGBAFormat);texture.needsUpdate=true;return texture;
  }
  function makeWorld(){
    world=new T.Group();world.name='procedural-world';scene.add(world);
    var geometry=new T.SphereGeometry(650,32,16),position=geometry.attributes.position,colors=[],top=new T.Color('#5b9fd4'),horizon=new T.Color('#c3dce4'),lower=new T.Color('#a8d9ed'),color=new T.Color();
    for(var i=0;i<position.count;i++){
      var h=position.getY(i)/650;
      if(h>=0)color.copy(horizon).lerp(top,Math.pow(h,.55));else color.copy(horizon).lerp(lower,Math.min(1,-h*3));
      colors.push(color.r,color.g,color.b);
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    sky=mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false,depthWrite:false}),world);sky.name='procedural-sky';sky.frustumCulled=false;sky.renderOrder=-1000;
    sunDisc=mesh(new T.CircleGeometry(13,32),new T.MeshBasicMaterial({color:'#fff1c7',fog:false,transparent:true,opacity:.9,depthWrite:false}),world,-260,340,220);sunDisc.name='sun-disc';sunDisc.renderOrder=-900;
    var mountainPositions=[],mountainColors=[],mountainIndices=[],mountainLow=new T.Color('#718892'),mountainHigh=new T.Color('#b7c4c5'),mountainSegments=128;
    for(var mi=0;mi<=mountainSegments;mi++){
      var angle=mi/mountainSegments*Math.PI*2,radius=418+28*Math.sin(mi*.23)+13*Math.cos(mi*.71),ridge=48+16*Math.sin(mi*.37)+11*Math.sin(mi*1.73)+7*Math.cos(mi*.19),mx=Math.cos(angle)*radius,mz=Math.sin(angle)*radius;
      mountainPositions.push(mx,-4,mz,Math.cos(angle)*(radius-18),ridge,Math.sin(angle)*(radius-18));
      mountainColors.push(mountainLow.r,mountainLow.g,mountainLow.b,mountainHigh.r,mountainHigh.g,mountainHigh.b);
      if(mi<mountainSegments){var ma=mi*2;mountainIndices.push(ma,ma+2,ma+1,ma+1,ma+2,ma+3);}
    }
    var mountainGeo=new T.BufferGeometry();mountainGeo.setAttribute('position',new T.Float32BufferAttribute(mountainPositions,3));mountainGeo.setAttribute('color',new T.Float32BufferAttribute(mountainColors,3));mountainGeo.setIndex(mountainIndices);var mountains=mesh(mountainGeo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:true}),world);mountains.name='distant-mountains';
  }
  function roundedBox(w,h,d,r,material,parent,x,y,z,name){
    var shape=new T.Shape(),w2=w/2-r,h2=h/2-r,rr=Math.min(r,w2,h2);
    shape.moveTo(-w2+rr,-h2);shape.lineTo(w2-rr,-h2);shape.quadraticCurveTo(w2,-h2,w2,-h2+rr);shape.lineTo(w2,h2-rr);shape.quadraticCurveTo(w2,h2,w2-rr,h2);shape.lineTo(-w2+rr,h2);shape.quadraticCurveTo(-w2,h2,-w2,h2-rr);shape.lineTo(-w2,-h2+rr);shape.quadraticCurveTo(-w2,-h2,-w2+rr,-h2);
    var geo=new T.ExtrudeGeometry(shape,{depth:Math.max(.001,d-2*r),bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:r,bevelThickness:r,curveSegments:4});geo.center();var m=mesh(geo,material,parent,x,y,z);if(name)m.name=name;return m;
  }
  function init(el){
    T=THREE;camPos=new T.Vector3();lookPos=new T.Vector3(); canvas=el; hud=document.getElementById('hud'); minimap=document.getElementById('map');ctxMini=minimap.getContext('2d');
    try {renderer=new T.WebGLRenderer({canvas:el,antialias:true,alpha:false,powerPreference:'high-performance'});} catch(e){document.getElementById('fatal').hidden=false;throw e;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)); renderer.setSize(innerWidth,innerHeight,false);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap; renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
    scene=new T.Scene();scene.background=new T.Color('#a8d9ed');scene.fog=new T.Fog('#c3dce4',180,620);
    camera=new T.PerspectiveCamera(66,innerWidth/innerHeight,.1,900);
    scene.add(new T.HemisphereLight(0xe6f4ff,0x556346,1.55));
    sun=new T.DirectionalLight(0xffedcf,3.2);sun.position.set(-45,90,55);sun.castShadow=true;sun.shadow.mapSize.set(3072,3072);sun.shadow.camera.left=-60;sun.shadow.camera.right=60;sun.shadow.camera.top=60;sun.shadow.camera.bottom=-60;sun.shadow.camera.near=1;sun.shadow.camera.far=260;sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00025;sun.shadow.normalBias=.025;scene.add(sun);scene.add(sun.target);makeWorld();
    window.addEventListener('resize',resize);
  }
  function resize(){if(!renderer)return;renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
  function disposeObject(root){if(!root)return;root.traverse(function(o){if(o.geometry)o.geometry.dispose();if(o.material){var a=Array.isArray(o.material)?o.material:[o.material];a.forEach(function(m){Object.keys(m).forEach(function(k){var v=m[k];if(v&&v.isTexture)v.dispose();});m.dispose();});}});if(root.parent)root.parent.remove(root);}
  function makeTrack(track){
    if(trackGroup)disposeObject(trackGroup);
    startLights=[];
    trackGroup=new T.Group();trackGroup.name='track';scene.add(trackGroup);
    var grassSurfaces=surfaceTextures('grass'),grassMaterial=new T.MeshStandardMaterial({color:'#ffffff',map:grassSurfaces.map,bumpMap:grassSurfaces.bump,bumpScale:.035,roughness:1});
    configureTexture(grassMaterial.map,520);configureTexture(grassMaterial.bumpMap,520);
    var grass=mesh(new T.PlaneGeometry(2600,2600),grassMaterial,trackGroup,0,-.12,0);grass.name='grass-ground';grass.rotation.x=-Math.PI/2;grass.receiveShadow=true;
    var asphaltSurfaces=surfaceTextures('asphalt'),asphalt=new T.MeshStandardMaterial({color:'#ffffff',map:asphaltSurfaces.map,bumpMap:asphaltSurfaces.bump,bumpScale:.042,roughness:.88,metalness:.02});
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
    var barrierRubber=surfaceTextures('rubber');configureTexture(barrierRubber.bump,3);
    var tireMats=[new T.MeshStandardMaterial({color:'#202326',bumpMap:barrierRubber.bump,bumpScale:.018,roughness:.94}),new T.MeshStandardMaterial({color:'#a83932',bumpMap:barrierRubber.bump,bumpScale:.018,roughness:.94}),new T.MeshStandardMaterial({color:'#e4e2d9',bumpMap:barrierRubber.bump,bumpScale:.018,roughness:.94})],linerMat=new T.MeshStandardMaterial({color:'#141619',bumpMap:barrierRubber.bump,bumpScale:.018,roughness:.96});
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
    var gantryDark=mat('#11151a',.34),gantryRed=new T.MeshStandardMaterial({color:'#e10600',emissive:'#4a0000',emissiveIntensity:.35,roughness:.3,metalness:.35}),gantryOffset=track.halfWidth+1.25;
    var postGeo=new T.BoxGeometry(.24,4.4,.24);
    for(var side of [-1,1]){var post=mesh(postGeo,gantryDark,trackGroup,start.x+leftX*side*gantryOffset,2.2,-start.y-leftY*side*gantryOffset);post.name='start-gantry';post.castShadow=true;}
    var beam=mesh(new T.BoxGeometry(gantryOffset*2,.32,.38),gantryRed,trackGroup,start.x,4.5,-start.y);beam.name='start-gantry';beam.rotation.y=start.heading+Math.PI/2;beam.castShadow=true;
    var startLightGeo=new T.SphereGeometry(.12,12,8);
    for(var li=-2;li<=2;li++){
      var lightMaterial=new T.MeshStandardMaterial({color:'#ff2038',emissive:'#ff1028',emissiveIntensity:1.8,roughness:.22}),light=mesh(startLightGeo,lightMaterial,trackGroup,start.x+leftX*li*.65-Math.cos(start.heading)*.28,4.5,-start.y-leftY*li*.65+Math.sin(start.heading)*.28);light.name='start-light';startLights.push(light);
    }
    var panelCount=Math.ceil(track.length/34),panelGeo=new T.BoxGeometry(2.4,.72,.08),panelMaterial=new T.MeshStandardMaterial({color:'#ffffff',roughness:.52,metalness:.12,side:T.DoubleSide}),panels=new T.InstancedMesh(panelGeo,panelMaterial,panelCount);panels.name='trackside-panel';panels.castShadow=true;panels.receiveShadow=true;trackGroup.add(panels);
    var legGeo=new T.BoxGeometry(.08,.82,.08),legMaterial=mat('#20262b',.5),panelLegs=new T.InstancedMesh(legGeo,legMaterial,panelCount*2);panelLegs.name='trackside-panel-leg';panelLegs.castShadow=true;panelLegs.receiveShadow=true;trackGroup.add(panelLegs);
    var panelPalette=['#e10600','#11151a','#f4f1e8'].map(function(c){return new T.Color(c);});
    for(var pi=0;pi<panelCount;pi++){
      var ps=(pi+.5)*track.length/panelCount,pp=track.pointAt(ps),plx=-Math.sin(pp.heading),ply=Math.cos(pp.heading),panelSide=pi%2?-1:1,offset=track.wallDist+1.5;
      dummy.position.set(pp.x+plx*panelSide*offset,.98,-(pp.y+ply*panelSide*offset));dummy.rotation.set(0,pp.heading,0);dummy.scale.set(1,1,1);dummy.updateMatrix();panels.setMatrixAt(pi,dummy.matrix);panels.setColorAt(pi,panelPalette[pi%3]);
      for(var legSide of [-1,1]){dummy.position.set(pp.x+plx*panelSide*offset+Math.cos(pp.heading)*legSide*.85,.41,-(pp.y+ply*panelSide*offset)-Math.sin(pp.heading)*legSide*.85);dummy.updateMatrix();panelLegs.setMatrixAt(pi*2+(legSide>0?1:0),dummy.matrix);}
    }
    panels.instanceMatrix.needsUpdate=true;if(panels.instanceColor)panels.instanceColor.needsUpdate=true;panels.computeBoundingSphere();panelLegs.instanceMatrix.needsUpdate=true;panelLegs.computeBoundingSphere();
    // Arbres instanciés déterministes dans le paysage — localisés selon la piste, jamais caméra.
    var trunkG=new T.CylinderGeometry(.13,.23,2.5,12,3),trunkM=mat('#5a3d2c',.95);
    var coneGeos=[new T.ConeGeometry(1.45,2.1,20,3),new T.ConeGeometry(1.18,1.9,20,3),new T.ConeGeometry(.90,1.7,20,3),new T.ConeGeometry(.58,1.4,20,3)];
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
  function makeKart(){
    kart=new T.Group();kart.name='kart';scene.add(kart);
    var kartPaint=Physics.activeKart==='sprint'?'#f4a900':(Physics.activeKart==='endurance'?'#1679d2':'#e10600');
    var paint=new T.MeshPhysicalMaterial({color:kartPaint,roughness:.24,metalness:.25,clearcoat:1,clearcoatRoughness:.12});
    var flash=new T.MeshStandardMaterial({color:'#ff2a2a',emissive:'#ff1010',emissiveIntensity:.35,roughness:.3});
    var carbonSurfaces=carbonTextures(),carbon=new T.MeshStandardMaterial({color:'#ffffff',map:carbonSurfaces.map,bumpMap:carbonSurfaces.bump,bumpScale:.012,roughness:.42,metalness:.35});
    var black=mat('#111418',.38),metal=new T.MeshStandardMaterial({color:'#c7ccd1',roughness:.24,metalness:.85});
    var rubberSurfaces=surfaceTextures('rubber'),rubber=new T.MeshStandardMaterial({color:'#ffffff',map:rubberSurfaces.map,bumpMap:rubberSurfaces.bump,bumpScale:.018,roughness:.92});
    configureTexture(rubber.map,2);configureTexture(rubber.bumpMap,2);
    var suit=mat('#11151c',.72),suitRed=mat('#c80912',.55),glove=mat('#080a0d',.8),white=mat('#f4f4f0',.32);
    var visorMaterial=new T.MeshPhysicalMaterial({color:'#101c28',metalness:.45,roughness:.08,transparent:true,opacity:.92,clearcoat:1,clearcoatRoughness:.08,side:T.DoubleSide,depthWrite:false});
    brakeMaterial=new T.MeshStandardMaterial({color:'#7f110d',emissive:'#ff2a18',emissiveIntensity:0,roughness:.35});

    roundedBox(1.65,.10,.92,.035,carbon,kart,-.05,.20,0,'kart-carbon');
    roundedBox(1.42,.16,.82,.055,paint,kart,-.05,.30,0,'kart-chassis');
    var nose=mesh(new T.ConeGeometry(.32,.68,4,2),paint,kart,.78,.30,0);nose.name='kart-chassis';nose.rotation.z=-Math.PI/2;nose.rotation.x=Math.PI/4;nose.scale.z=.85;
    for(var side of [-1,1]){
      roundedBox(.88,.20,.24,.045,paint,kart,-.18,.36,side*.46,'kart-chassis');
      roundedBox(.52,.12,.025,.01,carbon,kart,-.12,.38,side*.59,'kart-carbon');
      roundedBox(.64,.035,.03,.008,flash,kart,-.12,.47,side*.59,'kart-flash');
      for(var boltX of [-.45,.05]){var bolt=mesh(new T.CylinderGeometry(.022,.022,.018,8),metal,kart,boltX,.36,side*.60);bolt.name='kart-bolt';bolt.rotation.x=Math.PI/2;}
      roundedBox(.16,.05,.10,.015,metal,kart,.48,.23,side*.17,'kart-pedal');
    }
    roundedBox(.48,.16,.52,.06,carbon,kart,-.28,.43,0,'kart-carbon');
    var seatBack=roundedBox(.16,.58,.52,.05,carbon,kart,-.48,.70,0,'kart-carbon');seatBack.rotation.z=-.18;
    var seatInsert=roundedBox(.08,.36,.34,.025,suitRed,kart,-.34,.72,0,'kart-seat-insert');seatInsert.rotation.z=-.18;
    roundedBox(.42,.34,.46,.04,metal,kart,-.62,.48,.12,'kart-engine');
    var engineCylinder=mesh(new T.CylinderGeometry(.09,.11,.36,16),metal,kart,-.60,.72,.14);engineCylinder.rotation.z=.15;
    for(var fin=0;fin<3;fin++){var cooling=mesh(new T.TorusGeometry(.11,.012,6,16),black,kart,-.60,.62+fin*.07,.14);cooling.rotation.x=Math.PI/2;}
    var exhaust=mesh(new T.CylinderGeometry(.055,.07,.42,16,1,true),metal,kart,-.92,.34,.28);exhaust.name='kart-exhaust';exhaust.rotation.z=Math.PI/2;
    var exhaustInner=mesh(new T.CylinderGeometry(.042,.052,.43,12,1,true),black,kart,-.92,.34,.28);exhaustInner.rotation.z=Math.PI/2;
    roundedBox(.12,.10,1.72,.025,metal,kart,1.02,.27,0,'kart-bumper');
    roundedBox(.12,.10,1.55,.025,metal,kart,-.88,.27,0,'kart-bumper');

    var steering=new T.Group();steering.name='steering-wheel';steering.position.set(.48,.67,0);steering.rotation.y=Math.PI/2;steering.rotation.x=.36;kart.add(steering);steeringWheel=steering;
    mesh(new T.TorusGeometry(.24,.022,10,32),black,steering,0,0,0);
    for(var angle of [0,Math.PI*2/3,-Math.PI*2/3]){var spoke=mesh(new T.BoxGeometry(.22,.022,.022),metal,steering,0,0,0);spoke.name='steering-spoke';spoke.rotation.z=angle;}
    mesh(new T.SphereGeometry(.045,12,8),metal,steering,0,0,0);

    wheelMeshes=[];wheelSteerGroups=[];wheelSpinGroups=[];
    var tireGeo=new T.CylinderGeometry(Physics.KART.wheelRadius,Physics.KART.wheelRadius,.18,24);tireGeo.rotateX(Math.PI/2);
    var sidewallGeo=new T.TorusGeometry(Physics.KART.wheelRadius*.82,Physics.KART.wheelRadius*.18,8,24);
    var hubGeo=new T.CylinderGeometry(Physics.KART.wheelRadius*.45,Physics.KART.wheelRadius*.45,.19,16);hubGeo.rotateX(Math.PI/2);
    var lugGeo=new T.CylinderGeometry(.012,.012,.015,6);lugGeo.rotateX(Math.PI/2);
    var treadGeo=new T.BoxGeometry(.035,.075,.19),discGeo=new T.CylinderGeometry(Physics.KART.wheelRadius*.48,Physics.KART.wheelRadius*.48,.012,20);discGeo.rotateX(Math.PI/2);
    var caliperGeo=new T.BoxGeometry(.07,.14,.035);
    for(var axle of [{x:Physics.KART.a,half:Physics.KART.halfTrackFront},{x:-Physics.KART.b,half:Physics.KART.halfTrackRear}])for(var side of [-1,1]){
      var steerGroup=new T.Group();steerGroup.position.set(axle.x,Physics.KART.wheelRadius+.02,side*axle.half);kart.add(steerGroup);var spinGroup=new T.Group();steerGroup.add(spinGroup);
      var wh=mesh(tireGeo,rubber,spinGroup,0,0,0);wh.name='kart-tire';wheelMeshes.push(wh);
      for(var shoulder of [-1,1]){var sidewall=mesh(sidewallGeo,rubber,spinGroup,0,0,shoulder*.065);sidewall.name='kart-tire-sidewall';}
      mesh(hubGeo,metal,spinGroup,0,0,0);
      for(var lug=0;lug<5;lug++){var a=lug*Math.PI*2/5;var nut=mesh(lugGeo,metal,spinGroup,Math.cos(a)*Physics.KART.wheelRadius*.28,Math.sin(a)*Physics.KART.wheelRadius*.28,side*.102);nut.name='kart-lug';}
      var tread=new T.InstancedMesh(treadGeo,rubber,18);tread.name='kart-tire-tread';spinGroup.add(tread);var treadDummy=new T.Object3D();
      for(var treadIndex=0;treadIndex<18;treadIndex++){var ta=treadIndex*Math.PI*2/18;treadDummy.position.set(Math.cos(ta)*(Physics.KART.wheelRadius+.006),Math.sin(ta)*(Physics.KART.wheelRadius+.006),0);treadDummy.rotation.set(0,0,ta);treadDummy.updateMatrix();tread.setMatrixAt(treadIndex,treadDummy.matrix);}tread.instanceMatrix.needsUpdate=true;tread.computeBoundingSphere();
      var disc=mesh(discGeo,black,spinGroup,0,0,side*.103);disc.name='kart-brake-disc';var caliper=mesh(caliperGeo,flash,steerGroup,0,Physics.KART.wheelRadius*.55,side*.128);caliper.name='kart-brake-caliper';
      wheelSteerGroups.push(steerGroup);wheelSpinGroups.push(spinGroup);
    }

    var driver=new T.Group();driver.name='driver';kart.add(driver);
    var hips=mesh(new T.SphereGeometry(.22,20,12),suit,driver,-.20,.53,0);hips.name='driver-hips';hips.scale.set(1.1,.75,1.15);
    var torso=mesh(new T.CapsuleGeometry(.19,.34,6,12),suit,driver,-.02,.82,0);torso.name='driver-torso';torso.scale.set(1,1,1.22);torso.rotation.z=-.22;
    var chest=roundedBox(.07,.30,.34,.02,suitRed,driver,.17,.84,0,'driver-stripe');chest.rotation.z=-.22;
    function limb(radius,length,material,x,y,z,rx,rz){var part=mesh(new T.CapsuleGeometry(radius,length,5,10),material,driver,x,y,z);part.name='driver-limb';part.rotation.x=rx;part.rotation.z=rz;return part;}
    for(var side of [-1,1]){
      limb(.065,.24,suit,.10,.80,side*.24,side*.25,-.65);
      limb(.055,.24,suit,.31,.69,side*.19,side*.35,-1.25);
      var hand=mesh(new T.SphereGeometry(.07,12,8),glove,driver,.47,.67,side*.20);hand.name='driver-hand';hand.scale.set(1.2,.8,1);
      var shoulder=mesh(new T.SphereGeometry(.09,12,8),suitRed,driver,.02,.92,side*.23);shoulder.name='driver-shoulder';
      limb(.09,.30,suit,.10,.46,side*.16,0,-1.05);
      limb(.07,.30,suit,.36,.29,side*.16,0,.35);
      roundedBox(.24,.12,.16,.035,glove,driver,.50,.18,side*.16,'driver-boot');
    }
    mesh(new T.CylinderGeometry(.07,.08,.12,12),glove,driver,.07,1.02,0);

    var helmet=new T.Group();helmet.name='helmet';helmet.position.set(.12,1.12,0);kart.add(helmet);
    var shell=mesh(new T.SphereGeometry(.235,32,20),paint,helmet,0,0,0);shell.name='helmet-shell';shell.scale.set(1.05,1.08,1);
    var rearPanel=mesh(new T.SphereGeometry(.20,24,16),black,helmet,-.15,-.01,0);rearPanel.name='helmet-rear-panel';rearPanel.scale.set(.60,1.02,1.02);
    var visorAngle={phiStart:Math.PI*.65,phiLength:Math.PI*.70,thetaStart:Math.PI*.36,thetaLength:Math.PI*.30};
    mesh(new T.SphereGeometry(.252,24,8,visorAngle.phiStart,visorAngle.phiLength,visorAngle.thetaStart,visorAngle.thetaLength),black,helmet,0,0,0).name='helmet-visor-gasket';
    mesh(new T.SphereGeometry(.256,24,8,visorAngle.phiStart,visorAngle.phiLength,visorAngle.thetaStart,visorAngle.thetaLength),visorMaterial,helmet,0,0,0).name='helmet-visor';
    roundedBox(.28,.025,.07,.01,white,helmet,-.02,.255,0,'helmet-stripe');
    for(var side of [-1,1])roundedBox(.24,.07,.025,.008,black,helmet,-.03,.03,side*.225,'helmet-stripe');
    var spoiler=roundedBox(.14,.045,.38,.018,black,helmet,-.245,.06,0,'helmet-spoiler');spoiler.rotation.z=-.12;
    for(var ventZ of [-.09,0,.09])roundedBox(.035,.055,.045,.008,black,helmet,-.225,-.06,ventZ,'helmet-vent');
    roundedBox(.03,.16,.06,.008,white,helmet,-.23,.02,0,'helmet-stripe');

    var brakeLight=mesh(new T.BoxGeometry(.05,.12,.32),brakeMaterial,kart,-.94,.46,0);brakeLight.name='brake-light';
    kart.traverse(function(o){if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    var contactGeo=new T.PlaneGeometry(2.5,2);contactGeo.rotateX(-Math.PI/2);contactShadow=mesh(contactGeo,new T.MeshBasicMaterial({color:0x000000,map:radialTexture(1.5),transparent:true,opacity:.34,depthWrite:false,side:T.DoubleSide}),kart,-.05,.038,0);contactShadow.name='kart-contact-shadow';contactShadow.renderOrder=2;contactShadow.castShadow=false;contactShadow.receiveShadow=false;
    var markMat=new T.MeshBasicMaterial({color:0x17191b,transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide});
    var markGeo=new T.CircleGeometry(.14,10);markGeo.rotateX(-Math.PI/2);marks=[];
    for(var m=0;m<40;m++){var mark=mesh(markGeo,markMat,scene,0,-50,0);mark.visible=false;marks.push(mark);}
    smokeMat=new T.MeshBasicMaterial({color:0xe2e9e8,map:radialTexture(2.2),transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide});
    smokeGeo=new T.PlaneGeometry(.42,.42);smoke=[];
    for(var z=0;z<18;z++){var puff=mesh(smokeGeo,smokeMat.clone(),scene,0,-50,0);puff.name='smoke-puff';puff.renderOrder=3;puff.visible=false;smoke.push({mesh:puff,life:0});}
  }
  function drawMap(track,st,tutorialLine){
    var w=minimap.width,h=minimap.height;ctxMini.clearRect(0,0,w,h);ctxMini.fillStyle='rgba(9,22,26,.78)';ctxMini.fillRect(0,0,w,h);
    var pts=track.pts,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(var p of pts){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
    if(tutorialLine)for(var p of tutorialLine){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
    var scale=Math.min((w-24)/(maxX-minX),(h-24)/(maxY-minY));
    function mapped(p){return{x:12+(p.x-minX)*scale,y:h-12-(p.y-minY)*scale};}
    ctxMini.beginPath();pts.forEach(function(p,i){var q=mapped(p);i?ctxMini.lineTo(q.x,q.y):ctxMini.moveTo(q.x,q.y);});ctxMini.closePath();ctxMini.strokeStyle='#bdc2a9';ctxMini.lineWidth=5;ctxMini.stroke();
    if(tutorialLine&&tutorialLine.length){ctxMini.beginPath();tutorialLine.forEach(function(p,i){var q=mapped(p);i?ctxMini.lineTo(q.x,q.y):ctxMini.moveTo(q.x,q.y);});ctxMini.closePath();ctxMini.strokeStyle='#55ef9a';ctxMini.lineWidth=2;ctxMini.stroke();}
    var q=mapped(st);ctxMini.fillStyle='#ff5e4d';ctxMini.beginPath();ctxMini.arc(q.x,q.y,4,0,Math.PI*2);ctxMini.fill();
  }
  function updateHUD(st,timing,opts){document.getElementById('speed').textContent=String(Math.round(Math.hypot(st.u,st.v)*3.6)).padStart(3,'0');document.getElementById('rpm').style.width=Math.min(100,st.rpm/Physics.KART.maxRPM*100)+'%';document.getElementById('rpm-num').textContent=Math.round(st.rpm)+' tr/min';document.getElementById('lap').textContent=timing.lap;document.getElementById('chrono').textContent=fmt(timing.time);document.getElementById('last').textContent=fmt(timing.last);document.getElementById('best').textContent=fmt(timing.best);document.getElementById('offtrack').classList.toggle('show',st.offTrack);document.getElementById('paused').classList.toggle('show',opts.paused);document.getElementById('start').classList.toggle('show',!opts.started);document.getElementById('cam-label').textContent=onboard?'CAMÉRA EMBARQUÉE':'CAMÉRA POURSUITE';drawMap(opts.track,st,opts.tutorialLine);}
  function fmt(t){if(!Number.isFinite(t))return'--:--.---';var m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(3);}
  function effects(st,dt){
    for(var i=0;i<smoke.length;i++){var p=smoke[i];if(p.life>0){p.life-=dt;if(p.life<=0)p.mesh.visible=false;else{p.mesh.material.opacity=.32*p.life/.7;p.mesh.scale.setScalar(1+(0.7-p.life)*2);p.mesh.position.y+=dt*.55;p.mesh.quaternion.copy(camera.quaternion);}}}
    var K=Physics.KART;
    var slip=Math.max(Math.abs(st.wheelSlip[2]||0),Math.abs(st.wheelSlip[3]||0));
    if(slip>.22&&Math.hypot(st.u,st.v)>5){var back=0;for(var w=2;w<4;w++){var side=w===2?-K.halfTrackRear:K.halfTrackRear,wx=st.x-Math.cos(st.heading)*K.b-Math.sin(st.heading)*side,wy=st.y-Math.sin(st.heading)*K.b+Math.cos(st.heading)*side;var mk=marks[markIndex++%marks.length];mk.position.set(wx,.055,-wy);mk.rotation.y=-st.heading;mk.visible=true;}smokeClock+=dt;if(smokeClock>.075){smokeClock=0;var puff=smoke.find(function(q){return q.life<=0;});if(puff){puff.life=.7;puff.mesh.position.set(st.x-Math.cos(st.heading)*K.b,.18,-st.y+Math.sin(st.heading)*K.b);puff.mesh.scale.setScalar(.55);puff.mesh.material.opacity=.32;puff.mesh.visible=true;}}}
  }
  function render(st,track,timing,dt,opts){clock+=Math.min(dt,.05);smoothHeading+=((st.heading-smoothHeading+Math.PI*3)%(Math.PI*2)-Math.PI)*Math.min(1,dt*5);kart.position.set(st.x,0,-st.y);kart.rotation.y=st.heading;for(var i=0;i<4;i++){wheelSteerGroups[i].rotation.y=i<2?st.wheelSteer[i]:0;wheelSpinGroups[i].rotation.z-=st.u*dt/Physics.KART.wheelRadius;}if(steeringWheel)steeringWheel.rotation.z=-(st.wheelSteer[0]||0)*2.4;world.position.set(st.x,0,-st.y);var startLightColor=timing.started?'#35ff7a':'#ff2038';for(var lightIndex=0;lightIndex<startLights.length;lightIndex++){var lightMaterial=startLights[lightIndex].material;lightMaterial.color.set(startLightColor);lightMaterial.emissive.set(startLightColor);lightMaterial.emissiveIntensity=timing.started?2.6:1.8;}
    if(onboard){camPos.set(st.x+Math.cos(st.heading)*.08,1.34,-st.y+Math.sin(st.heading)*.08);camera.position.lerp(camPos,.28);lookPos.set(st.x+Math.cos(st.heading)*18,1.18,-st.y-Math.sin(st.heading)*18);}
    else{var behind=8.2;camPos.set(st.x-Math.cos(smoothHeading)*behind,4.1,-st.y+Math.sin(smoothHeading)*behind);camera.position.lerp(camPos,Math.min(1,dt*4));lookPos.set(st.x+Math.cos(st.heading)*3,.8,-st.y-Math.sin(st.heading)*3);}
    sun.position.set(st.x-45,90,-st.y+55);sun.target.position.set(st.x,0,-st.y);sun.target.updateMatrixWorld();
    camera.lookAt(lookPos);sunDisc.quaternion.copy(camera.quaternion);effects(st,Math.min(dt,.05));updateHUD(st,timing,opts);brakeMaterial.emissiveIntensity=st.brakeCommand>0?1.8:0;renderer.render(scene,camera);
  }
  function setPaused(v){paused=v;var el=document.getElementById('paused');if(el)el.classList.toggle('show',v);}
  function disposeKart(){
    if(kart)disposeObject(kart);kart=null;steeringWheel=null;contactShadow=null;
    for(var i=0;i<marks.length;i++)disposeObject(marks[i]);
    for(var j=0;j<smoke.length;j++)disposeObject(smoke[j].mesh);
    marks=[];smoke=[];markIndex=0;smokeClock=0;if(smokeMat){smokeMat.dispose();smokeMat=null;}
  }
  return {init:init,build:makeTrack,makeKart:makeKart,render:render,setPaused:setPaused,toggleCamera:function(){onboard=!onboard;},disposeKart:disposeKart, get renderer(){return renderer;}};
})();
