// One renderer moves between the story, interactive lab and paper. The Earth
// is a ray/sphere intersection in an orthographic camera. All geometry,
// including the orbit ring, uses the same camera plane in viewport heights.
(function(){
"use strict";
const $=id=>document.getElementById(id);
const canvas=$("cosmos"),root=$("sky");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const TAU=Math.PI*2, mix=(a,b,t)=>a+(b-a)*t;
const bound=(x,l=0,h=1)=>Math.min(h,Math.max(l,x));
const ease=t=>t*t*(3-2*t);
const stopPoints=[400,350,300,120];
let mode="overview",flight=0,alt=400,elapsed=0,globe=false,paused=reduced.matches;
let width=0,height=0,aspect=1,idle=0,last=0,raf=0,dirty=true;
let rx=0,ry=0,targetX=0,targetY=0,dx=0,dy=0,drag=null;
let renderer,scene,camera,craft,world,U,ready=false,enabled=false;
const sceneTag=document.querySelector(".callout");

function schedule(){
  dirty=true;
  if(!raf&&!document.hidden)raf=requestAnimationFrame(render);
}
function measure(){
  width=root.clientWidth;height=root.clientHeight;
  if(!width||!height)return;
  aspect=width/height;
  if(renderer){
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt(2600000/(width*height))));
    renderer.setSize(width,height,false);
    camera.left=-aspect/2;camera.right=aspect/2;
    camera.updateProjectionMatrix();
  }
  schedule();
}
function reset(){
  dx=dy=targetX=targetY=0;
  schedule();
}
function fallback(){
  enabled=false;
  document.documentElement.classList.add("flat");
  root.classList.remove("lit");
  schedule();
}
window.spaceView={
  switchTo(page){
    mode=page;reset();
    const host=mode==="overview"?$("homeStage"):mode==="research"?$("researchStage"):$("labStage");
    if(root.parentNode!==host)host.appendChild(root);
    measure();
  },
  sample(h,progress){alt=h;elapsed=progress;schedule();},
  story(x){flight=bound(x,0,3);schedule();},
  pause(v){paused=v;schedule();},
  reset,
  camera(){
    globe=!globe;reset();
    return globe;
  }
};

const vertexShader=`
varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.999,1.);}
`;
const fragmentShader=`
precision highp float;
uniform sampler2D dayMap,cloudMap,nightMap,stars;
uniform float radius,aspect,longitude,tilt,moment,ring,ringRadius,entry,px,flare;
uniform vec2 center;
varying vec2 coord;
const float PI=3.14159265;
vec2 rot(vec2 p,float t){
  float a=cos(t), b=sin(t);
  return vec2(a*p.x-b*p.y,b*p.x+a*p.y);
}
void main(){
  vec2 xy=vec2(coord.x*aspect,coord.y);
  vec2 p=xy-center;
  float dist=length(p);
  float edge=dist-radius;
  float limb=abs(edge);
  vec2 q=p/radius;
  vec3 sky=vec3(.010,.017,.035)+vec3(.012,.027,.06)*smoothstep(.0,1.,coord.x);
  sky+=texture2D(stars,vec2(xy.x*.58,xy.y)+vec2(longitude*.23,moment*.0002)).rgb;
  float lit=smoothstep(-.49,.08,dot(p/max(dist,.00001),vec2(1.,.15))-.15);
  float envelope=exp(-limb*13.)*.28+exp(-limb*65.)*.71+exp(-limb*330.)*.49;
  vec3 air=mix(vec3(.092,.28,.73),vec3(.16,.57,1.),lit);
  air=mix(air,vec3(1.,.26,.058),entry*.76);
  vec3 space=sky+air*envelope*(.63+.38*lit);
  vec3 col=space;
  if(edge<px){
    vec3 normal=normalize(vec3(q,sqrt(max(0.,1.-dot(q,q)))));
    vec3 P=normal;
    P.yz=rot(P.yz,tilt);
    vec2 tc=vec2(.5+atan(P.x,P.z)/(2.*PI)+longitude,.5+asin(clamp(P.y,-1.,1.))/PI);
    vec3 day=texture2D(dayMap,tc).rgb;
    vec3 night=texture2D(nightMap,tc).rgb;
    vec2 cloudUV=tc+vec2(moment*.00010,0.);
    float clouds=texture2D(cloudMap,cloudUV).r;
    float shadow=texture2D(cloudMap,cloudUV+vec2(.00048,.00036)).r;
    float light=dot(normal,normalize(vec3(.91,.30,-.1)));
    float daylight=smoothstep(-.08,.36,light);
    vec3 land=day*vec3(1.09,1.05,1.)+vec3(.010,.047,.086);
    float ocean=smoothstep(.015,.15,day.b-day.r);
    land=mix(land,vec3(.025,.18,.375)+day*vec3(.12,.27,.51),ocean);
    float h=smoothstep(.05,.93,clouds);
    vec3 cloudColor=mix(vec3(.66,.76,.91),vec3(1.,1.,1.),max(light,.0));
    land*=1.-.54*shadow;
    land=mix(land,cloudColor,h);
    land*=.48+.69*sqrt(max(.0,light));
    vec3 dark=vec3(.006,.015,.041)+day*.085+clouds*vec3(.025,.06,.11);
    float lights=max(.0,night.r-.081);
    dark+=vec3(1.,.68,.32)*pow(lights,1.48)*1.86*(1.-h*.71);
    vec3 ground=mix(dark,land,daylight);
    float fresnel=pow(1.-normal.z,4.3);
    ground=mix(ground,air*vec3(.84,1.,1.25),(.2+.52*daylight)*fresnel);
    ground+=vec3(.35,.67,1.)*pow(1.-normal.z,17.);
    ground+=air*(.2+.34*daylight)*exp(-limb*121.);
    col=mix(ground,space,smoothstep(-px,px,edge));
  }
  // The sunrise follows the spherical limb rather than a fixed screen flare.
  vec2 sun=rot(vec2(0.,radius),.33);
  float arc=length(p-sun);
  float sunGlow=.36*exp(-arc*7.)+.69*exp(-arc*34.)+1.6*exp(-arc*180.);
  sunGlow+=.69*exp(-limb*348.-arc*11.);
  col+=flare*vec3(1.,.59,.27)*sunGlow*(.64+.36*smoothstep(-.03,.002,edge));
  col+=flare*vec3(.77,.65,.59)*exp(-arc*72.);
  if(ring>0.){
    vec2 uv=rot(p,-.39);
    uv.y/=.47;
    float d=abs(length(uv)-ringRadius);
    float f=1.-smoothstep(px*.19,px*1.9,d);
    float front=uv.y<0.||edge>0.?1.:0.;
    col=mix(col,vec3(1.,.67,.38),front*ring*(f*.94+.13*exp(-d*110.)));
  }
  gl_FragColor=vec4(col,1.);
}
`;

function starTexture(T){
  const el=document.createElement("canvas");
  const c=el.getContext("2d");
  el.width=2280;el.height=1320;
  let seed=132;
  const random=()=>((seed=Math.imul(16807,seed)>>>0)/4294967296);
  for(let i=0;i<3900;i++){
    const x=random()*el.width,y=random()*el.height;
    const mag=random()**5;
    const r=.26+mag*1.1;
    const tone=random();
    const color=tone<.18?"255,214,177":tone<.56?"164,203,255":"240,245,255";
    if(mag>.92){
      const g=c.createRadialGradient(x,y,0,x,y,r*4);
      g.addColorStop(0,"rgba("+color+",.31)");g.addColorStop(1,"rgba("+color+",0)");
      c.fillStyle=g;c.fillRect(x-r*4,y-r*4,r*8,r*8);
    }
    c.fillStyle="rgba("+color+","+(random()*.42+.17+mag*.26)+")";
    c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
  }
  const t=new T.CanvasTexture(el);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.premultiplyAlpha=true;
  return t;
}
function prepare(T){
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
  scene=new T.Scene();
  camera=new T.OrthographicCamera(-1,1,.5,-.5,.01,15);
  camera.position.z=5;
  U={};
  for(const k of ["dayMap","nightMap","cloudMap","stars","radius","aspect","longitude","tilt","moment","center","ring","ringRadius","entry","px","flare"])U[k]={value:0};
  U.stars.value=starTexture(T);
  U.center.value=new T.Vector2();
  world=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:U,vertexShader,fragmentShader,depthWrite:false,depthTest:false
  }));
  world.frustumCulled=false;
  world.renderOrder=-100;
  scene.add(world);
  craft=window.makeSatellite(T);
  scene.add(craft);
  scene.add(new T.HemisphereLight(0xd6e8ff,0x8299c5,1.57));
  for(const [rgb,power,x,y,z] of [[0xfff1da,3.85,-5,5,4],[0x8abbff,2.36,3,-2,1],[0xffb976,4,-4,1,-3],[0xc9e3ff,3.4,3,5,-4]]){
    const light=new T.DirectionalLight(rgb,power);
    light.position.set(x,y,z);scene.add(light);
  }
  const loader=new T.TextureLoader();
  const texture=name=>new Promise((resolve,reject)=>{
    loader.load("maps/"+name+".jpg",t=>{
      t.wrapS=T.RepeatWrapping;
      t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      resolve(t);
    },undefined,reject);
  });
  Promise.all(["day","night","clouds"].map(texture)).then(([day,night,clouds])=>{
    U.dayMap.value=day;U.nightMap.value=night;U.cloudMap.value=clouds;
    enabled=ready=true;measure();
  }).catch(fallback);
  renderer.debug.onShaderError=()=>{ready=false;fallback();};
}
function draw(t){
  const isHome=mode==="overview",small=(width<=760&&aspect<1)||aspect<.96;
  let radius,centerX,top,longitude,tilt,heading,pitch,yaw,x,y,size,ring=0,ringRadius=0,phase=0,entry=0,flare=1;
  const drift=Math.sin(t*.31);
  if(isHome){
    const i=Math.min(Math.floor(flight),2),u=ease(flight-i);
    const k=(...a)=>mix(a[i],a[i+1],u);
    const h=k(...stopPoints);
    $("sceneHeight").textContent=Math.round(h)+" km";
    sceneTag.style.opacity=bound(1-flight*3.5);
    const planetSize=small?.97:Math.max(1.27,aspect*1.07);
    radius=k(planetSize,planetSize*1.35,small?.20:.305,planetSize*1.22);
    centerX=k(small?.8:.77,1.03,small?.54:.727,small?.72:.875);
    top=k(small?.745:.595,small?.795:.76,small?.475:.205,small?.675:.515);
    longitude=k(-.20,.18,.035,-.21)+t*.00078;
    tilt=k(.745,.83,-.36,.73)+dy*.22;
    x=k(small?.502:.704,small?.58:.765,small?.54:.727,small?.6:.703);
    y=k(small?.562:.389,small?.63:.485,small?.675:.51,small?.62:.43);
    size=k(small?.95:.531,small?1.42:1.04,.105,small?.59:.295)*aspect;
    size=Math.min(size,k(1.02,1.96,.235,.59));
    pitch=k(.41,.19,.42,-.19);
    yaw=k(-.41,-.73,-.25,.58);
    heading=k(small?.53:.375,-.44,.2,-.32);
    ring=k(0,0,1,0);
    phase=-1.13+.6*Math.sin(idle*.18);
    ringRadius=(small?.20:.305)*(1+h/1120);
    entry=k(0,0,0,.74);
    flare=k(1,.48,0,1.13);
    if(small)size*=.96;
  }else if(mode==="research"||globe){
    radius=Math.min(.325,aspect*.295);
    if(mode==="research")radius=Math.min(.336,aspect*.316);
    centerX=mode==="research"?.5:width<570?.66:.69;
    top=(mode==="research"?.49:.435)-radius;
    if(mode==="simulator"&&width<570){radius=Math.min(.213,aspect*.196);top=.495-radius;centerX=.687;}
    if(mode==="simulator"&&document.body.classList.contains("cinema")&&aspect<1){
      radius=.29*aspect;top=.535-radius;centerX=.50;
    }
    longitude=.018+t*.0029+elapsed*.24;
    tilt=-.39+dy*.56;
    ring=1;
    flare=0;ringRadius=radius*(1+(mode==="research"?400:alt)/1300);
    phase=mode==="research"?-.87+.66*Math.sin(t*.18):-.68+elapsed*TAU;
    x=centerX;y=top+radius;size=radius*.56;pitch=.3;heading=.13;yaw=-.39;
  }else{
    radius=aspect*1.18;
    centerX=.79;
    top=.628;
    longitude=-.20+elapsed*.705+t*.00077;
    tilt=.76;
    flare=.69;
    size=Math.min(.42*aspect,.865);
    x=width<550?.722:.68;
    y=.64-.282*Math.sqrt(alt/510);
    if(document.body.classList.contains("cinema")){
      size=Math.min(.54*aspect,.91);
      x=.657;y=.68-.279*Math.sqrt(alt/490);
      if(aspect<1){size=aspect*.88;x=.5;y=.693-.17*Math.sqrt(alt/490);top=.70;}
    }
    pitch=.37;yaw=-.37;heading=.297;
  }
  const spin=dx;
  if(ring>0){
    const ax=ringRadius*Math.cos(phase),ay=ringRadius*.47*Math.sin(phase);
    x+=ring*(ax*Math.cos(.39)-ay*Math.sin(.39))/aspect;
    y-=ring*(ax*Math.sin(.39)+ay*Math.cos(.39));
    if(ring>.985&&ay>0&&Math.hypot(ax,ay)<radius){
      // The spacecraft is behind the globe. Hide its mesh instead of
      // drawing it through the surface.
      size=0;
    }
  }
  const wobble=Math.sin(t*.46)*.009;
  y+=wobble*(1-ring);
  if(!enabled){
    root.style.setProperty("--x",x*100+"%");
    root.style.setProperty("--y",y*100+"%");
    root.style.setProperty("--w",Math.max(size/aspect,.18)*100+"%");
    return;
  }
  craft.position.set((x-.5)*aspect,.5-y,0);
  craft.scale.setScalar(size/10);
  craft.visible=size>.00001;
  craft.rotation.set(pitch+dy+.05*drift,yaw+spin+.095*Math.sin(t*.23),heading+wobble,"ZXY");
  U.aspect.value=aspect;
  U.radius.value=radius;
  U.center.value.set(centerX*aspect,1-top-radius);
  U.longitude.value=longitude+spin*(ring>.9?.136:.009);
  U.tilt.value=tilt;
  U.moment.value=t;
  U.ring.value=ring;
  U.ringRadius.value=ringRadius;
  U.entry.value=entry;
  U.flare.value=flare;
  U.px.value=1/height;
  renderer.render(scene,camera);
  if(ready&&!root.classList.contains("lit"))root.classList.add("lit");
}
function render(now){
  raf=0;
  if(!width||!height||mode==="experiments"||document.hidden)return;
  const delta=Math.max(0,Math.min(.08,(now-last)/1000));
  if(!dirty&&now-last<1000/32){raf=requestAnimationFrame(render);return;}
  last=now;
  if(!paused)idle+=delta;
  const speed=reduced.matches?1:1-Math.exp(-delta*15);
  dx+=((targetX+rx)-dx)*speed;
  dy+=((targetY+ry)-dy)*speed;
  draw(idle);
  dirty=false;
  if((enabled&&!paused)||Math.abs(dx-targetX-rx)+Math.abs(dy-targetY-ry)>.001)raf=requestAnimationFrame(render);
}
canvas.onpointerdown=e=>{
  if(!enabled||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,tx:targetX,ty:targetY};
  canvas.classList.add("held");
};
canvas.onpointermove=e=>{
  if(drag){
    targetX=drag.tx+(e.clientX-drag.x)*.011;
    targetY=bound(drag.ty+(e.clientY-drag.y)*.012,-1.44,1.44);
  }else if(!paused&&e.pointerType==="mouse"&&mode==="overview"){
    rx=(e.offsetX/width-.5)*.22;ry=(e.offsetY/height-.5)*.18;
  }
  schedule();
};
canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null;canvas.classList.remove("held");};
canvas.onpointerleave=()=>{rx=ry=0;schedule();};
canvas.onkeydown=e=>{
  const d={ArrowLeft:[-.16,0],ArrowRight:[.16,0],ArrowUp:[0,-.16],ArrowDown:[0,.16]}[e.key];
  if(!d)return;
  targetX+=d[0];targetY=bound(targetY+d[1],-1.44,1.44);schedule();e.preventDefault();
};
canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();fallback();});
canvas.addEventListener("webglcontextrestored",()=>{enabled=ready;document.documentElement.classList.remove("flat");measure();});
try{prepare(THREE);}catch(error){console.warn("3D unavailable",error.message);fallback();}
new ResizeObserver(measure).observe(root);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)schedule();});
measure();
})();
