// Keep the scientific controls alive when changing sections.
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const beats=[$("opening"),$("drag"),$("fall"),$("finale")];
  const dots=Array.from(document.querySelectorAll(".chapters button"));
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const layout=matchMedia("(max-width:760px), (max-aspect-ratio: 24/25)");
  const view=window.spaceView;
  let page="",stop=0,paused=reduced.matches;
  const chapterSize=()=>Math.max(1,($("story").offsetHeight-$("theater").offsetHeight)/3);
  function jump(index){
    window.scrollTo({top:Math.round(chapterSize()*index),behavior:reduced.matches?"instant":"smooth"});
  }
  function onScroll(){
    if(page!=="overview")return;
    const p=Math.min(3,Math.max(0,scrollY/chapterSize()));
    stop=Math.round(p);
    view.story(reduced.matches?stop:p);
    beats.forEach((el,i)=>{
      const distance=reduced.matches?Math.abs(i-stop):Math.abs(p-i);
      const opacity=i===stop?Math.max(.55,Math.min(1,(.675-distance)*3.15)):0;
      el.style.opacity=opacity;
      el.style.visibility=opacity>0?"visible":"hidden";
      el.style.transform="translateY(calc("+(layout.matches?"0%":"-50%")+" + "+((i-p)*(reduced.matches?0:65))+"px))";
      el.inert=stop!==i;
      el.classList.toggle("inactive",stop!==i);
      if(stop!==i)dots[i].removeAttribute("aria-current");
      else dots[i].setAttribute("aria-current","step");
    });
    $("descend").querySelector("span").textContent=stop===3?"Back to orbit":"Scroll to descend";
  }
  dots.forEach((btn,i)=>btn.onclick=()=>jump(i));
  $("descend").onclick=()=>jump((stop+1)%4);
  window.addEventListener("scroll",onScroll,{passive:true});
  window.addEventListener("resize",onScroll);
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
    window.scrollTo(0,0);
    onScroll();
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
  reduced.addEventListener("change",()=>{setMotion(reduced.matches);onScroll();});
  document.querySelectorAll(".restore").forEach(el=>el.onclick=view.reset);
  function expand(value){
    document.body.classList.toggle("cinema",value);
    $("expand").setAttribute("aria-pressed",String(value));
    $("expand").title=value?"Exit expanded view":"Expand simulation";
    $("expand").setAttribute("aria-label",$("expand").title);
    $("mast").inert=$("parameters").inert=value;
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
