// World-space wake billboards. The leading edge curves around each part,
// followed by two turbulent shear layers. All drift follows the same vector
// as the separation of the parts in satellite.js. Colours are illustrative.
window.makePlasma=function(T,scene){
  "use strict";
  let seed=7622;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const texels=new Uint8Array(256*256*4);
  for(let i=0;i<texels.length;i++)texels[i]=random()*255;
  const wind=new T.DataTexture(texels,256,256,T.RGBAFormat);
  wind.magFilter=wind.minFilter=T.LinearFilter;
  wind.wrapS=wind.wrapT=T.RepeatWrapping;
  wind.needsUpdate=true;
  const clock={value:0};
  const vertexShader=`
    varying vec2 flow;
    void main(){
      flow=uv*vec2(16.,8.)-vec2(3.,4.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `;
  const fragmentShader=`
    varying vec2 flow;
    uniform sampler2D wind;
    uniform float clock,energy,phase;
    vec4 field(vec2 p){return texture2D(wind,(p+phase)/256.)-.5;}
    void main(){
      float x=flow.x;
      float d=max(0.,x);
      float advect=clock*(12.+sin(phase));
      float width=1.14+.164*d;
      vec2 p=vec2((x-advect)*.81,flow.y*2.15);
      vec4 warp=field(p*.54);
      vec4 ripples=field(p+warp.xy*.87);
      vec4 fine=field(p*vec2(2.65,3.81)+ripples.zw*1.43);
      float noise=dot(vec3(warp.x,ripples.x,fine.y),vec3(.78,.57,.38));
      float y=flow.y+(noise+.28*fine.x)*(.045+.105*d);
      float radius=length(vec2(min(x,0.),y));
      float shock=abs(radius-width);
      float fade=1.-smoothstep(4.,12.9,d);
      float rim=exp(-shock*10./(1.+.42*d));
      float sheath=exp(-shock*2.22);
      float head=exp(-length(vec2(x,y))*.75);
      float interior=1.-smoothstep(width*.33,width,radius);
      float stream=smoothstep(-.88,1.,x)*interior;
      float plume=stream*clamp(.41+noise+fine.r*.45,0.,1.);
      float falloff=exp(-d*.205)*fade*(1.-smoothstep(2.56,3.98,abs(flow.y)));
      float front=1.-smoothstep(.2,2.55,d);
      float ribbon=(rim*.86+sheath*.78)*max(.18,1.+noise*.84)+plume*.92;
      vec3 color=vec3(1.,.153,.023)*(ribbon+head*.74);
      color+=vec3(1.,.53,.094)*(rim*1.25+plume*.42)*(.56+front);
      color+=vec3(.78,.95,1.)*front*rim*rim*.97;
      color+=vec3(.25,.18,.72)*exp(-abs(radius-width-.28)*8.)*front*.4;
      color+=vec3(.26,.047,.012)*stream;
      color*=smoothstep(-3.,-1.65,x)*falloff*energy;
      gl_FragColor=vec4(color,1.);
    }
  `;
  const plane=new T.PlaneGeometry(16,8);
  plane.translate(5,0,0);
  const angle=Math.atan2(.51,.86);
  const additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending};
  const plumes=Array.from({length:12},(_,i)=>{
    const uniforms={wind:{value:wind},clock,energy:{value:0},phase:{value:random()*210}};
    const m=new T.Mesh(plane,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,...additive}));
    m.rotation.z=angle;m.renderOrder=1;m.visible=false;
    scene.add(m);
    return m;
  });

  // Streaks are small tapered, feathered quads. Time drives the short-lived
  // sparks only. The debris cloud itself can be scrubbed even while paused.
  const N=340,planes=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(N*12),3).setUsage(T.DynamicDrawUsage);
  const info=new T.BufferAttribute(new Float32Array(N*12),3).setUsage(T.DynamicDrawUsage);
  const indices=[];
  const seeds=Array.from({length:N},(_,i)=>{
    const n=i*4;
    indices.push(n,n+1,n+2,n+2,n+1,n+3);
    return [random(),random(),random(),random(),random(),random(),random()];
  });
  planes.setIndex(indices);
  planes.setAttribute("position",pos);planes.setAttribute("streak",info);
  const embers=new T.Mesh(planes,new T.ShaderMaterial({
    ...additive,side:T.DoubleSide,depthTest:false,
    vertexShader:`
      attribute vec3 streak;
      varying vec3 st;
      void main(){
        st=streak;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 st;
      void main(){
        float core=1.-abs(st.y);
        float light=core*core*st.z*(1.-st.x*st.x);
        gl_FragColor=vec4(vec3(1.,.24+.53*core*core,.055+.32*pow(core,6.))*light,1.);
      }
    `
  }));
  embers.frustumCulled=false;embers.visible=false;embers.renderOrder=2;
  scene.add(embers);
  const bus={};
  return function update(craft,parts,progress,heat,time){
    const fade=Math.max(0,Math.min(1,(progress-.615)/.145));
    const left=1-fade*fade*(3-2*fade);
    const scale=craft.scale.x;
    Object.assign(bus,craft.position,{r:scale*1.42*left,heat:Math.min(1,left*4)});
    clock.value=time;
    for(let i=0;i<plumes.length;i++){
      const s=i?parts[i-1]:bus;
      const plume=plumes[i];
      plume.visible=!!s&&s.heat*heat>.002;
      if(!plume.visible)continue;
      plume.position.set(s.x,s.y,s.z-.38*s.r);
      plume.scale.setScalar(s.r);
      plume.material.uniforms.energy.value=heat*s.heat*(i?.61:.88);
    }
    embers.visible=progress>.025&&progress<1;
    if(!embers.visible)return;

    let count=0;
    const c=Math.cos(angle),s=Math.sin(angle);
    const residual=Math.min(1,Math.max(0,(1-progress)/.18));
    for(let j=0;j<N;j++){
      const [start,rate,side,bias,spread,len,sz]=seeds[j];
      const src=j<N*.48||!parts.length?bus:parts[j%parts.length];
      const detached=src!==bus;
      const cooling=progress>.65&&!detached;
      const energy=cooling?residual:heat*src.heat;
      if(energy<.005)continue;
      const a=(start+clock.value*(.42+rate*1.55))%1;
      const radius=cooling?scale*.25:src.r;
      const distance=(.42+2.7*rate)*a*scale*4+(cooling?(progress-.65)*scale*13:0);
      const slope=(spread-.5)*.69;
      const across=radius*(side-.5)*2.5+distance*slope;
      const along=distance-radius*(.6+.74*bias);
      const x=src.x+c*along-s*across,y=src.y+s*along+c*across;
      const z=src.z+scale*(bias-.5)*3;
      const length=scale*(.036+.94*len**4)*(.48+a);
      const w=scale*(.009+.027*sz);
      const intensity=energy*(1-a)**1.2*(.55+sz*2);
      for(let k=0;k<4;k++){
        const f=k>>1,sign=(k&1)*2-1;
        const u=f*length,v=sign*w+u*slope;
        pos.setXYZ(count,x+c*u-s*v,y+s*u+c*v,z);
        info.setXYZ(count,f,sign,intensity);
        count++;
      }
    }
    planes.setDrawRange(0,count*1.5);
    pos.needsUpdate=info.needsUpdate=true;
  };
};
