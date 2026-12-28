// Keep the scientific controls alive when changing sections.
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const beats=Array.from(document.querySelectorAll("#theater .caption"));
  const dots=Array.from(document.querySelectorAll(".chapters button"));
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const layout=matchMedia("(max-width:760px), (max-aspect-ratio: 24/25)");
  const view=window.spaceView;
  const baseline=OrbitModel.simulate(presets.small);
  const end=beats.length-1;
  let page="",stop=0,paused=reduced.matches;
  let target=0,position=0,tick=0,previous=0,watching=false;
  const chapterSize=()=>Math.max(1,($("story").offsetHeight-$("theater").offsetHeight)/end);

  function playback(value){
    watching=value;
    $("endWatch").hidden=!value;
    $("turn").hidden=value||position>5.73;
    $("watch").innerHTML=icon(value?"pause":"play")+(value?"Stop descent":"Play descent");
    $("motion").hidden=value;
  }
  function stopWatching(){if(watching)playback(false);}
  function paint(p){
    const state=Descent.sample(p,baseline);
    view.story(state);
    const after=state.burn>0;
    $("sceneHeight").textContent=state.burn>.91?"Burn-up":(after?"≈ ":"")+Math.round(state.h)+" km";
    $("turn").hidden=watching||state.burn>.91;
    $("sceneTime").textContent=after?"Illustration":"Day "+fmt(state.days,1,0);
    $("theater").style.setProperty("--progress",p/end*100+"%");
    stop=Math.round(p);
    beats.forEach((el,i)=>{
      const d=i-p;
      el.style.opacity=i===stop?1:0;
      el.style.visibility=i===stop?"visible":"hidden";
      el.style.transform="translateY(calc("+(layout.matches?"0%":"-50%")+" + "+(d*(reduced.matches?0:38))+"px))";
      el.inert=stop!==i;
      if(stop!==i)dots[i].removeAttribute("aria-current");
      else dots[i].setAttribute("aria-current","step");
    });
    $("descend").querySelector("span").textContent=p>=end-.05?"Back to orbit":"Scroll to descend";
    $("descend").classList.toggle("return",p>=end-.05);
  }
  function schedule(){
    if(!tick&&page==="overview"){
      previous=performance.now();
      tick=requestAnimationFrame(advance);
    }
  }
  function advance(now){
    tick=0;
    if(page!=="overview")return;
    const dt=Math.max(0,(now-previous)/1000);
    previous=now;
    if(watching){
      position=target=Math.min(end,position+Math.min(.1,dt)/(position<3?3.2:4.2));
      window.scrollTo(0,Math.round(chapterSize()*position));
      if(position===end)playback(false);
    }else{
      position=reduced.matches?Math.round(target):Descent.follow(position,target,dt);
    }
    paint(position);
    if(watching||(!reduced.matches&&position!==target))tick=requestAnimationFrame(advance);
  }
  function onScroll(){
    if(page!=="overview"||watching)return;
    const unit=chapterSize();
    target=Math.min(end,Math.max(0,scrollY/unit));
    if(Math.abs(target-Math.round(target))*unit<1.1)target=Math.round(target);
    schedule();
  }
  function jump(index){
    stopWatching();
    window.scrollTo(0,Math.round(chapterSize()*index));
    onScroll();
  }
  function playStory(){
    if(watching){stopWatching();return;}
    if(position>end-.55)position=target=0;
    if(paused&&!reduced.matches)setMotion(false);
    playback(true);schedule();
  }
  $("watch").onclick=$("replay").onclick=playStory;
  $("endWatch").onclick=stopWatching;
  for(const event of ["wheel","touchstart","pointerdown"]){
    window.addEventListener(event,e=>{
      if(!e.target.closest?.("#watch,#endWatch"))stopWatching();
    },{passive:true});
  }
  window.addEventListener("keydown",e=>{
    if(["Escape","ArrowDown","ArrowUp","PageUp","PageDown","Home","End"," "].includes(e.key))stopWatching();
  });
  dots.forEach((btn,i)=>{
    btn.title=btn.getAttribute("aria-label");
    btn.onclick=()=>jump(i);
  });
  $("descend").onclick=()=>jump(position>=end-.05?0:Math.min(end,Math.floor(position+.06)+1));
  window.addEventListener("scroll",onScroll,{passive:true});
  window.addEventListener("resize",()=>{
    if(page!=="overview"||watching)return;
    window.scrollTo(0,Math.round(target*chapterSize()));
    onScroll();
  });
  function menu(open){
    $("menu").setAttribute("aria-expanded",String(open));
    $("menu").setAttribute("aria-label",open?"Close menu":"Open menu");
    $("mast").classList.toggle("open",open);
  }
  $("menu").onclick=()=>menu(!$("mast").classList.contains("open"));
  document.addEventListener("keydown",e=>{if(e.key==="Escape")menu(false);});
  document.addEventListener("click",e=>{
    if(!e.target.closest("#mast")||e.target.closest("a"))menu(false);
    if(e.target.closest('a[href="#overview"]')&&page==="overview")jump(0);
  });
  function navigate(){
    stopWatching();
    position=target=0;
    expand(false);
    const requested=location.hash.slice(1);
    page=["simulator","experiments","research"].includes(requested)?requested:"overview";
    const lab=page==="simulator"||page==="experiments";
    document.body.dataset.page=page;
    document.title="OrbitLab · "+({overview:"Orbital decay in 3D",research:"Research",simulator:"Simulator",experiments:"Experiments"})[page];
    $("story").hidden=page!=="overview";
    $("lab").hidden=!lab;
    $("research").hidden=page!=="research";
    document.querySelectorAll("nav a").forEach(link=>{
      if(link.hash==="#"+page)link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    });
    menu(false);pause();
    view.switchTo(page);
    if(lab){
      $("labTitle").textContent=page==="simulator"?"Simulator":"Experiments";
      showStudy(page==="experiments");
    }
    if(requested==="reentry")position=target=4;
    window.scrollTo(0,position?Math.round(position*chapterSize()):0);
    if(page==="overview")paint(position);
  }
  function setMotion(value){
    paused=value;
    view.pause(paused);
    $("motion").innerHTML=icon(paused?"play":"pause");
    $("motion").title=paused?"Resume motion":"Pause motion";
    $("motion").setAttribute("aria-label",$("motion").title);
  }
  $("motion").onclick=()=>setMotion(!paused);
  setMotion(paused);
  reduced.addEventListener("change",()=>{stopWatching();setMotion(reduced.matches);onScroll();});
  document.querySelectorAll(".restore").forEach(el=>el.onclick=view.reset);
  function expand(value){
    document.body.classList.toggle("cinema",value);
    $("expand").setAttribute("aria-pressed",String(value));
    $("expand").title=value?"Exit expanded view":"Expand simulation";
    $("expand").setAttribute("aria-label",$("expand").title);
    $("mast").inert=$("parameters").inert=value;
    document.querySelectorAll("[data-metric]").forEach(button=>button.disabled=value);
    document.querySelectorAll(".plotCard,.labTitle").forEach(el=>el.inert=value);
  }
  $("expand").onclick=()=>expand(!document.body.classList.contains("cinema"));
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&document.body.classList.contains("cinema"))expand(false);
  });
  $("switchCamera").onclick=()=>{
    const globe=view.camera();
    $("switchCamera").innerHTML=icon(globe?"sat":"orbit")+(globe?"Satellite view":"Globe view");
  };
  $("method").onclick=()=>$("guideButton").click();
  const data=[300,350,400,450,500].map(altitudeKm=>({
    h:altitudeKm,days:OrbitModel.simulate({...presets.small,altitudeKm}).lifetimeDays
  }));
  $("altitudeBars").innerHTML=data.map(({h,days})=>
    '<div><span>'+h+' km</span><i style="--bar:'+days/data.at(-1).days*100+'%"></i><b>'+fmt(days,days>1000?0:1)+' days</b></div>'
  ).join("");
  if("scrollRestoration" in history)history.scrollRestoration="manual";
  window.addEventListener("hashchange",navigate);
  navigate();
})();
