// Original OrbitLab Earth-observation spacecraft. All geometry and textures
// are made locally. The proportions are illustrative, not physical inputs.
window.makeSatellite = function makeSatellite(T) {
  "use strict";
  const V = (x,y,z) => new T.Vector3(x,y,z);
  const PI = Math.PI, TAU = PI*2;
  const craft = new T.Group();
  craft.name = "OrbitLab imager";
  let seed = 2543;
  function rand() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function texture(w,h,draw) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d"),w,h);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  // Clipped wafer corners, carrier strips, contacts, fine collector lines
  // and a broad iridescent reflection across the cover glass.
  const solar = texture(768,1344,(c,w,h) => {
    c.fillStyle = "#0a102d";
    c.fillRect(0,0,w,h);
    for (let i=0; i<8; i++) {
      for (let j=0; j<14; j++) {
        const x=i*96,y=j*96;
        c.save();
        c.translate(x,y);
        c.beginPath();
        c.moveTo(10,2);
        for (const p of [[86,2],[94,10],[94,86],[86,94],[10,94],[2,86],[2,10]]) c.lineTo(...p);
        c.closePath();
        c.fillStyle = 'hsl('+(229+rand()*13)+',58%,'+(26+rand()*10)+'%)';
        c.fill();
        c.strokeStyle = "#7783bb";
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = "rgba(150,182,252,.46)";
        for (let k=9;k<92;k+=6) c.fillRect(6,k,84,.9);
        c.fillStyle = "#8a9bcf";
        c.fillRect(24,2,1.35,92);
        c.fillRect(71,2,1.35,92);
        c.fillStyle = "#d1b07d";
        for (const x0 of [22,69]) c.fillRect(x0,0,5,5);
        c.restore();
      }
    }
    const light = c.createLinearGradient(0,0,w,h);
    for (const [s,color] of [[0,"#769cff26"],[.27,"#12144100"],[.44,"#2d55c62c"],
      [.59,"#97b7ff41"],[.8,"#3a34b300"],[1,"#040c2855"]]) light.addColorStop(s,color);
    c.fillStyle=light;
    c.fillRect(0,0,w,h);
    c.fillStyle="#afbad6";
    c.fillRect(w/2-1.5,0,3,h);
    c.fillRect(0,h/2-1.5,w,3);
  });
  const optics = texture(512,512,c => {
    const g = c.createRadialGradient(265,260,5,256,256,255);
    for (const [s,color] of [[0,"#010410"],[.37,"#010715"],[.43,"#112960"],
      [.45,"#52a9dd"],[.47,"#122557"],[.59,"#060d28"],[.79,"#1f477e"],
      [.85,"#11255a"],[.93,"#0a1023"],[1,"#02040e"]]) g.addColorStop(s,color);
    c.fillStyle=g;
    c.fillRect(0,0,512,512);
    c.save();
    c.translate(154,128);
    c.rotate(-.53);
    c.scale(1,.39);
    const gleam=c.createRadialGradient(0,0,0,0,0,140);
    gleam.addColorStop(0,"#e0f9ffc9");
    gleam.addColorStop(.36,"#80d3ff7a");
    gleam.addColorStop(1,"#349eff00");
    c.fillStyle=gleam;
    c.fillRect(-140,-140,280,280);
    c.restore();
  });
  const nameplate=texture(768,144,c=>{
    c.fillStyle="#f8f7ed"; c.fillRect(0,0,768,144);
    c.fillStyle="#132440"; c.font="bold 113px Arial, sans-serif";
    c.textAlign="center"; c.textBaseline="middle"; c.fillText("ORBITLAB",386,80);
    c.fillStyle="#275bce"; c.fillRect(20,22,27,100);
    c.fillStyle="#b88336"; c.fillRect(722,22,14,100);
  });

  // The same finishes are shared across all of the detached assemblies.
  // Keep the texture fixed to the metal as it rotates, with a hotter leading
  // edge facing downrange. The colour is illustrative, not a temperature.
  const heating={value:0},clock={value:0},inverseSize={value:1};
  function hotSurface(shader) {
    Object.assign(shader.uniforms,{heating,clock,inverseSize});
    shader.vertexShader="uniform float inverseSize; varying vec4 metal;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       metal = vec4(position, length(modelMatrix[0].xyz)*inverseSize);`);
    shader.fragmentShader="uniform float heating,clock; varying vec4 metal;\n"+shader.fragmentShader.replace(
      "#include <opaque_fragment>",`
      if (heating > 0.) {
        float wind = max(0.,dot(normal,vec3(-.85,-.50,.16)));
        float edge = 1.-abs(normal.z);
        float wear = 1.-clamp(metal.w,0.,1.);
        vec3 grain = sin(metal.xyz*vec3(21.,17.,23.) + clock*vec3(3.,-2.,4.));
        float flicker = .064 * dot(grain,vec3(grain.z,grain.x,grain.y));
        float power = heating*(.34 + .54*wind + .22*edge + flicker) + .83*wear;
        float h2 = min(1.5,power*power);
        float h4 = h2*h2;
        outgoingLight *= 1.-.83*smoothstep(.04,.96,heating+wear);
        outgoingLight += vec3(1.85*h2,.39*h4,.072*h4*h4);
      }
      #include <opaque_fragment>`);
  }
  function finish(name,color,metalness=.27,roughness=.45,extra={}) {
    const material=new T.MeshStandardMaterial({name,color,metalness,roughness,...extra});
    material.onBeforeCompile=hotSurface;
    return material;
  }
  const white = finish("Ceramic blankets",0xfbf6e9,.13,.56);
  const titanium = finish("Machined titanium",0xc2cbd6,.52,.31);
  const champagne = finish("Anodized frame",0xe4d3b4,.43,.33);
  const gunmetal = finish("Graphite",0x444c5a,.49,.37);
  const black = finish("Optical black",0x111827,.12,.68);
  const brass = finish("Fasteners",0xe19637,.49,.29);
  const foil = finish("Thermal multilayer insulation",0xffb343,.43,.33,{flatShading:true});
  const amber = finish("Kapton loom",0xb65319,.16,.4);
  const solarCells=finish("Photovoltaic wafers",0xffffff,.21,.29,{
    map:solar,emissive:0xb1b9ff,emissiveMap:solar,emissiveIntensity:.28
  });
  const lens=finish("Coated objective",0xffffff,.07,.22,{
    map:optics,emissiveMap:optics,emissive:0xb8d8ff,emissiveIntensity:.39
  });
  const label=finish("Flight marking",0xffffff,.05,.56,{map:nameplate});
  const indicator=finish("Sensor window",0x5ab7ff,.2,.16,{emissive:0x2694ff,emissiveIntensity:1.1});

  // Batch all fixed parts with the same finish together within each assembly.
  // Share the indexed vertices of primitives and discard the construction list.
  const batches=new Map(),parts=[];
  function part(g,mat,pos=[0,0,0],rot) {
    if (rot && rot.isQuaternion) g.applyQuaternion(rot);
    else if (rot) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)));
    g.translate(...pos);
    if (!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat).push(g);
  }
  function assemble(name,origin,start,end,radius,travel,spread) {
    const assembly=new T.Group();
    assembly.name=name;
    assembly.position.copy(origin);
    for(const [mat,list] of batches) {
      let n=0,k=0;
      for(const g of list) {
        n+=g.attributes.position.count;
        k+=g.index ? g.index.count : g.attributes.position.count;
      }
      const g=new T.BufferGeometry();
      const idx=n>65535?new Uint32Array(k):new Uint16Array(k);
      for(const [key,size] of [["position",3],["normal",3],["uv",2]]) {
        const array=new Float32Array(n*size);
        let offset=0;
        for(const piece of list) {
          array.set(piece.attributes[key].array,offset);
          offset+=piece.attributes.position.count*size;
        }
        g.setAttribute(key,new T.BufferAttribute(array,size));
      }
      let offset=0,p=0;
      for(const piece of list) {
        const indices=piece.index && piece.index.array;
        const count=indices ? indices.length : piece.attributes.position.count;
        for(let j=0;j<count;j++) idx[p++]=offset+(indices?indices[j]:j);
        offset+=piece.attributes.position.count;
      }
      g.setIndex(new T.BufferAttribute(idx,1));
      const mesh=new T.Mesh(g,mat);
      mesh.position.copy(origin).negate();
      mesh.name=name+" / "+mat.name;
      assembly.add(mesh);
    }
    batches.clear();
    craft.add(assembly);
    parts.push({assembly,origin,start,end,radius,travel,spread});
  }
  const box=(m,p,w,h,d,r)=>part(new T.BoxGeometry(w,h,d),m,p,r);
  const face=(m,p,w,h,r)=>part(new T.PlaneGeometry(w,h),m,p,r);
  const ring=(m,p,r,t,rotation,n=48)=>part(new T.TorusGeometry(r,t,7,n),m,p,rotation);
  function rod(m,a,b,r,end=r,n=10) {
    const v=V(...a), w=V(...b), axis=w.clone().sub(v);
    const q=new T.Quaternion().setFromUnitVectors(V(0,1,0),axis.clone().normalize());
    part(new T.CylinderGeometry(end,r,axis.length(),n),m,v.lerp(w,.5).toArray(),q);
  }
  function wire(m,points,r=.017) {
    const path=new T.CatmullRomCurve3(points.map(p=>V(...p)));
    part(new T.TubeGeometry(path,22,r,6,false),m);
  }
  function deck(m,w,h,d,z,cut=.13) {
    const shape=new T.Shape();
    const x=w/2,y=h/2;
    shape.moveTo(-x+cut,-y);
    for (const p of [[x-cut,-y],[x,-y+cut],[x,y-cut],[x-cut,y],
      [-x+cut,y],[-x,y-cut],[-x,-y+cut]]) shape.lineTo(...p);
    shape.closePath();
    part(new T.ExtrudeGeometry(shape,{depth:d,bevelThickness:.009,bevelSize:.009,
      bevelSegments:1,steps:1}),m,[0,0,z-d/2]);
  }

  // Insulation blankets. Subtle ridges, slightly irregular triangulation and
  // pinned boundaries give the foil real folds that respond to moving light.
  function blanket(p,w,h,rot) {
    const nx=Math.ceil(w*21),ny=Math.ceil(h*20);
    const g=new T.PlaneGeometry(w,h,nx,ny);
    const v=g.attributes.position;
    const phase=rand()*TAU;
    for(let j=1;j<ny;j++) {
      for(let i=1;i<nx;i++) {
        const k=j*(nx+1)+i;
        const x=v.getX(k)+(rand()-.5)*w/nx*.65;
        const y=v.getY(k)+(rand()-.5)*h/ny*.65;
        const ridge=Math.abs(Math.sin(x*14+y*4+phase+.59*Math.sin(16*y)));
        const fold=.013*Math.sin(20*y+2*Math.sin(12*x+phase));
        v.setXYZ(k,x,y,.016+fold+.034*(1-ridge)+.023*(rand()-.5));
      }
    }
    g.computeVertexNormals();
    part(g,foil,p,rot);
  }

  // An octagonal central enclosure, separated load-bearing decks and rails.
  deck(gunmetal,1.95,1.74,1.54,-.015);
  deck(black,2.04,1.81,.15,-.765);
  deck(titanium,2.12,1.87,.076,-.844);
  deck(champagne,2.06,1.83,.087,.725);
  deck(black,2.02,1.8,.061,.795);
  deck(brass,1.95,1.74,.028,.84);
  blanket([0,0,.86],1.81,1.63);
  blanket([0,.887,-.09],1.68,1.26,[-PI/2,0,0]);
  for(const s of [-1,1]) {
    blanket([s*.987,0,-.028],1.38,1.5,[0,s*PI/2,0]);
    for(const t of [-1,1]) {
      const a=s*.904,b=t*.792;
      box(champagne,[a,b,-.013],.197,.135,1.54,[0,0,s*t*PI/4]);
      rod(titanium,[s*.982,t*.783,-.92],[s*.982,t*.783,.951],.04);
      box(white,[s*.845,t*.688,.89],.27,.26,.113,[0,0,PI/4]);
      rod(black,[s*.84,t*.692,.93],[s*.84,t*.692,.962],.049,.049,6);
      rod(titanium,[s*.84,t*.692,.958],[s*.84,t*.692,.976],.024,.024,6);
      box(titanium,[s*1.02,t*.607,-.19],.092,.24,.78);
      box(black,[s*1.076,t*.607,-.19],.032,.179,.676);
      for(let k=0;k<8;k++) box(white,[s*1.099,t*.607,-.48+k*.083],.049,.165,.035);
      box(white,[s*1.012,t*.319,.537],.132,.495,.17);
      for(const y of [.158,.46]) rod(gunmetal,[s*1.074,t*y,.54],[s*1.09,t*y,.54],.027,.027,6);
    }
    box(white,[s*.942,0,.898],.096,1.11,.108);
    box(white,[0,s*.848,.909],1.48,.085,.095);
    for(let j=0;j<6;j++) {
      rod(gunmetal,[s*.946,-.47+j*.186,.945],[s*.946,-.47+j*.186,.965],.021,.021,6);
      rod(gunmetal,[-.622+j*.249,s*.848,.951],[-.622+j*.249,s*.848,.968],.018,.018,6);
    }
    // Harness tied to a side bracket and routed down to the instrument deck.
    for (let j=0;j<3;j++) {
      wire([amber,black,white][j],[[s*1.03,.49,.6],[s*1.19,.45,.48+j*.04],
        [s*1.208,.267,.29+j*.04],[s*1.15,.101,.2+j*.04],[s*1.04,.021,.103+j*.04]],.014);
    }
    wire(black,[[s*.51,-.71,.953],[s*.66,-.657,1.01],[s*.704,-.34,1.02],
      [s*.803,-.169,.995],[s*.817,.231,.944]],.023);
    wire(brass,[[s*.58,-.698,.949],[s*.732,-.559,1.005],[s*.767,-.294,1.016],
      [s*.85,-.211,.959]],.014);
    box(champagne,[s*.804,.043,.97],.116,.123,.09);
    box(black,[s*.801,.348,.946],.119,.299,.11);
    for (let j=0;j<3;j++) rod(j===2?indicator:titanium,[s*.8,.252+j*.098,1],[s*.8,.252+j*.098,1.014],.032);
  }

  assemble("Bus",V(0,0,0),.615,.76,1,0,0);

  // Camera baffle, annular retaining rings, small fasteners and glass.
  function barrel(m,z0,z1,r0,r1=r0,n=56) {
    rod(m,[0,-.056,z0],[0,-.056,z1],r0,r1,n);
  }
  barrel(black,.904,.96,.707,.665,12);
  barrel(titanium,.959,1.02,.66,.639,12);
  barrel(gunmetal,1.02,1.063,.598);
  barrel(white,1.062,1.296,.558,.51);
  barrel(champagne,1.29,1.342,.521);
  barrel(black,1.34,1.428,.496);
  barrel(white,1.42,1.49,.505);
  barrel(gunmetal,1.487,1.526,.492,.466);
  barrel(black,1.526,1.539,.462);
  for(let i=0;i<24;i++) {
    const a=i*TAU/24,x=Math.cos(a),y=Math.sin(a);
    rod(i%2?gunmetal:brass,[.61*x,-.056+.61*y,1.017],[.61*x,-.056+.61*y,1.04],.019,.019,6);
    if(i%2===0) box(titanium,[x*.539,y*.539-.056,1.167],.026,.047,.212,[0,0,a]);
  }
  for(let j=0;j<4;j++) ring(gunmetal,[0,-.056,1.35+.022*j],.496,.008);
  ring(brass,[0,-.056,1.527],.448,.018);
  ring(black,[0,-.056,1.539],.38,.035);
  ring(titanium,[0,-.056,1.543],.341,.008);
  part(new T.CircleGeometry(.34,64),lens,[0,-.056,1.542]);
  box(black,[0,.706,.95],.965,.213,.066);
  face(label,[0,.706,.985],.933,.175);
  assemble("Camera",V(0,-.056,1.21),.665,.91,.57,3.4,-.85);

  // Top-mounted communications reflector, feed, mounting gimbal and antenna.
  box(gunmetal,[.403,.945,-.37],.503,.109,.53);
  rod(white,[.403,.97,-.37],[.403,1.243,-.37],.201,.117,18);
  rod(brass,[.223,1.235,-.351],[.588,1.235,-.351],.112,.112,18);
  const base=V(.438,1.326,-.253);
  const axis=V(.59,.49,.65).normalize();
  const dishQ=new T.Quaternion().setFromUnitVectors(V(0,0,1),axis);
  const dishPoint=(x,y,z)=>V(x,y,z).applyQuaternion(dishQ).add(base).toArray();
  const profile=[];
  for(let i=0;i<=16;i++) {
    const r=.549*i/16;
    profile.push(new T.Vector2(r,r*r*.49));
  }
  const bowl=new T.LatheGeometry(profile,64);
  bowl.rotateX(PI/2);
  // The back surface of a paraboloid has its own ribs and darker finish.
  const shell=bowl.clone();
  const index=bowl.index.array;
  for(let j=0;j<index.length;j+=3) [index[j],index[j+1]]=[index[j+1],index[j]];
  bowl.computeVertexNormals();
  part(bowl,white,base.toArray(),dishQ);
  part(shell,champagne,dishPoint(0,0,-.024),dishQ);
  ring(titanium,dishPoint(0,0,.137),.548,.017,dishQ);
  for(let j=0;j<12;j++) {
    const a=j*TAU/12,x=Math.cos(a),y=Math.sin(a);
    rod(titanium,dishPoint(0,0,-.088),dishPoint(x*.31,y*.31,.007),.019,.013);
    rod(titanium,dishPoint(x*.31,y*.31,.007),dishPoint(x*.533,y*.533,.113),.013);
    if(j%4===0) rod(gunmetal,dishPoint(x*.499,y*.499,.128),dishPoint(0,0,.43),.011);
  }
  rod(gunmetal,dishPoint(0,0,-.22),dishPoint(0,0,.016),.12,.071,24);
  rod(brass,dishPoint(0,0,.359),dishPoint(0,0,.461),.078,.049,16);
  rod(white,dishPoint(0,0,.46),dishPoint(0,0,.489),.052);
  assemble("Dish",base,.54,.751,.52,6.7,2.8);
  box(white,[-.584,.982,-.29],.43,.113,.48);
  rod(gunmetal,[-.584,1.03,-.29],[-.584,1.39,-.29],.129,.076,16);
  for(let i=0;i<4;i++) rod(i%2?white:brass,[-.584,1.111+i*.072,-.29],
    [-.584,1.156+i*.072,-.29],.133,.132,16);
  rod(titanium,[-.584,1.36,-.29],[-.584,1.89,-.29],.021,.009);
  rod(brass,[-.584,1.865,-.29],[-.584,1.908,-.29],.018);
  box(white,[-.307,.958,.428],1.09,.082,.363);
  box(black,[-.307,1.008,.428],.997,.025,.285);
  for(let i=0;i<11;i++) box(titanium,[-.753+.089*i,1.033,.428],.043,.039,.28,[0,0,.24]);
  assemble("Antenna",V(-.48,1.2,0),.555,.692,.31,7.3,-1.95);
  // Lower equipment tray and attitude-control nozzles.
  box(black,[0,-.967,0],1.59,.17,1.161);
  box(champagne,[0,-1.089,0],1.25,.263,1.01);
  blanket([0,-1.094,.519],1.23,.233);
  box(titanium,[0,-1.23,0],1.335,.036,1.091);
  for(const s of [-1,1]) {
    rod(brass,[s*.401,-1.232,0],[s*.401,-1.32,0],.134,.082,16);
    rod(gunmetal,[s*.401,-1.32,0],[s*.401,-1.493,0],.081,.145,20);
    rod(black,[s*.401,-1.493,0],[s*.401,-1.501,0],.117,.117,20);
    rod(champagne,[s*.745,-.98,.316],[s*1.183,-1.637,.316],.019,.011);
    rod(titanium,[s*.745,-.98,.316],[s*.867,-1.163,.316],.051,.042);
  }
  assemble("Thruster tray",V(0,-1.12,.06),.622,.85,.64,5.6,-3.2);

  // Rear thermal-control louvers and mounting interface.
  box(black,[0,0,-.889],1.73,1.533,.054);
  for(let i=0;i<15;i++) box(white,[0,-.7+i*.1,-.959],1.656,.063,.085,[.279,0,0]);
  ring(titanium,[0,0,-1.038],.577,.063);
  ring(black,[0,0,-1.072],.574,.033);
  assemble("Radiator",V(0,0,-.97),.586,.807,.72,6.5,1.8);

  // Each panel carries its own hinges, frame and harness. Failure starts at
  // the outboard hinges and progresses towards the spacecraft on each side.
  for(const s of [-1,1]) {
    const axle=(m,x1,x2,r)=>rod(m,[s*x1,0,0],[s*x2,0,0],r,r,24);
    axle(gunmetal,.978,1.228,.221);
    axle(white,1.078,1.189,.24);
    axle(brass,1.222,1.279,.181);
    axle(titanium,1.271,1.616,.102);
    axle(black,1.343,1.391,.161);
    axle(champagne,1.52,1.621,.166);
    for(const t of [-1,1]) {
      rod(titanium,[s*1.289,t*.066,0],[s*1.644,t*.658,0],.03);
      rod(gunmetal,[s*1.409,t*.061,-.02],[s*1.644,t*.338,-.02],.021);
      wire(t===1?amber:black,[[s*1.113,t*.173,.13],[s*1.28,t*.215,.17],
        [s*1.438,t*.159,.139],[s*1.625,t*.181,.054]],.021);
    }
    for(let j=0;j<3;j++) {
      const mid=2.158+j*1.135;
      box(gunmetal,[s*mid,0,0],1.08,1.928,.069);
      face(solarCells,[s*mid,0,.037],1.01,1.858);
      for(const t of [-1,1]) {
        const edge=mid+t*.526;
        box(titanium,[s*edge,0,.009],.028,1.926,.092);
        box(champagne,[s*mid,t*.952,.014],1.08,.025,.092);
        box(brass,[s*(mid+t*.501),0,.046],.008,1.859,.01);
        // Back panel brace and power trunk.
        rod(titanium,[s*edge,-.917,-.045],[s*(mid-t*.526),.917,-.045],.012);
        box(amber,[s*(mid+t*.256),0,-.04],.029,1.761,.023);
        for(const u of [-1,1]) {
          box(white,[s*edge,u*.91,.037],.055,.103,.056);
          rod(black,[s*edge,u*.912,.063],[s*edge,u*.912,.071],.012,.012,6);
        }
        if(j<2) {
          const x=s*(mid+.5675),y=t*.674;
          box(gunmetal,[x,y,.02],.184,.105,.081);
          rod(titanium,[x,y-.094,.056],[x,y+.094,.056],.035);
          rod(brass,[x,y-.037,.056],[x,y+.037,.056],.04);
        }
      }
      box(black,[s*mid,0,-.076],.227,.321,.052);
      if(j<2) wire(amber,[[s*(mid+.455),0,-.071],[s*(mid+.557),0,-.151],
        [s*(mid+.674),0,-.067]],.023);
      const delay=s===1?.041:0;
      assemble((s<0?"Port":"Starboard")+" panel "+(j+1),V(s*mid,0,0),
        .331-.061*j+delay,.55-.068*j+delay,.77,5.4+.94*j,s*[.6,2.7,1.2][j]);
    }
  }

  // Solve from scroll position alone so a reverse scroll puts every piece
  // exactly back on its mounting. Separation is in the camera frame while
  // each tumble is about the component's own local pivot.
  const wakes=[],offset=V(0,0,0),inverse=new T.Quaternion();
  const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
  for(const p of parts) {
    p.axis=V(rand()-.5,rand()-.5,rand()-.5).normalize();
    p.spin=TAU*(.78+rand()*1.4);
    p.depth=(rand()-.5)*3;
    p.wake={x:0,y:0,z:0,r:0,heat:0};
  }
  let breaking=false;
  craft.userData.reentry=function(progress,heat,time) {
    wakes.length=0;
    heating.value=progress>0?heat:0;
    clock.value=time;
    inverseSize.value=1/Math.max(1e-6,craft.scale.x);
    if(!breaking && progress<=.209)return wakes;
    breaking=progress>.209;
    inverse.copy(craft.quaternion).invert();
    for(const p of parts) {
      const {assembly,origin,start,end,travel,spread,wake}=p;
      const u=(progress-start)/(end-start);
      assembly.visible=u<1;
      if(!assembly.visible)continue;
      if(u<=0) {
        assembly.position.copy(origin);
        assembly.quaternion.identity();
        assembly.scale.setScalar(1);
        continue;
      }
      const scale=1-smooth(travel?(u-.14)/.86:u);
      assembly.scale.setScalar(scale);
      if(!travel)continue;
      const along=travel*u*(.38+.62*u);
      const cross=spread*u*(1.4-.4*u);
      offset.set(.86*along-.51*cross,.51*along+.86*cross,p.depth*u);
      assembly.position.copy(offset).applyQuaternion(inverse).add(origin);
      assembly.quaternion.setFromAxisAngle(p.axis,p.spin*u*(.64+.36*u));
      offset.copy(assembly.position).multiply(craft.scale).applyQuaternion(craft.quaternion).add(craft.position);
      wake.x=offset.x; wake.y=offset.y; wake.z=offset.z;
      wake.r=p.radius*scale*craft.scale.x;
      wake.heat=smooth(u/.11)*smooth(scale/.17);
      if(wake.r>.0001)wakes.push(wake);
    }
    return wakes;
  };
  return craft;
};
