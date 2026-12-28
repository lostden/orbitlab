// OrbitLab uses local data only. Each panel reads the same current trajectory.
"use strict";
const $ = id => document.getElementById(id);
const icons = {
  orbit:'<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="11" ry="6" transform="rotate(-38 12 12)"/><circle cx="19.5" cy="5" r="2" fill="currentColor"/>',
  flask:'<path d="M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M7 14h10"/>',
  book:'<path d="M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 6v15"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  altitude:'<path d="M3 20h18M12 3v13M7 8l5-5 5 5M7 12l5 5 5-5"/>',
  speed:'<path d="M3 18a10 10 0 1 1 18 0M12 14l6-7M5 13h1M8 8l1 1M12 6v1"/><circle cx="12" cy="14" r="1.2"/>',
  down:'<path d="M2 6l7 7 4-4 8 9m-7 0h7v-7"/>',
  timer:'<circle cx="12" cy="14" r="8"/><path d="M10 2h4M12 6V2m6 6 2-2m-8 8V9"/>',
  play:'<path d="M6 4l13 8-13 8z"/>',
  pause:'<path d="M6 4h4v16H6zM15 4h4v16h-4z"/>',
  rewind:'<path d="M6 5v14m13-14L9 12l10 7z"/>',
  chart:'<path d="M3 3v18h18M7 6l5 2 4 6 5 3"/>',
  pin:'<path d="m15 3 6 6m-7-5-5 6-5 1 9 9 1-5 6-5M8.5 15.5 3 21"/>',
  tune:'<path d="M3 6h4m4 0h10M3 12h11m4 0h3M3 18h6m4 0h8"/><circle cx="9" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="11" cy="18" r="2"/>',
  reset:'<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  sat:'<g transform="rotate(-38 12 12)"><rect x="8" y="7" width="8" height="10" rx="1"/><path d="M2 8h4v8H2zM18 8h4v8h-4zM6 12h2m8 0h2M12 7V4M10 4h4M12 17v3"/></g>',
  close:'<path d="M5 5l14 14M5 19 19 5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>'
};
const icon = name => '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+icons[name]+'</svg>';
document.querySelectorAll("[data-icon]").forEach(el => el.insertAdjacentHTML("afterbegin",icon(el.dataset.icon)));

const fields = {
  altitudeKm: {name:"Initial altitude",unit:"km",min:180,max:800,increment:1,digits:0},
  massKg: {name:"Satellite mass",unit:"kg",min:1,max:5000,increment:0.1,digits:1,log:true},
  areaM2: {name:"Cross-sectional area",unit:"m²",min:0.01,max:50,increment:0.01,digits:2,log:true,
    help:"The average area facing the airflow, including panels. Doubling this area halves lifetime in this model."},
  cd: {name:"Drag coefficient",unit:"",min:1,max:4,increment:0.01,digits:2,
    help:"A dimensionless measure of drag, affected by shape, materials and gas interactions. The default value is 2.2."},
  densityScale: {name:"Atmospheric density",unit:"×",min:0.25,max:4,increment:0.01,digits:2,log:true,
    help:"Scales the entire density profile. 1× uses the U.S. Standard Atmosphere 1976. This control explores sensitivity to density."}
};
const presets = {
  small: {altitudeKm:400,massKg:100,areaM2:1,cd:2.2,densityScale:1},
  cube: {altitudeKm:450,massKg:4,areaM2:0.03,cd:2.2,densityScale:1},
  imager: {altitudeKm:550,massKg:500,areaM2:4,cd:2.3,densityScale:1},
  sail: {altitudeKm:400,massKg:100,areaM2:10,cd:2.2,densityScale:1}
};
let params={...presets.small}, result, pinned, progress=0, playing=false, frame, previousTime;
let inStudy=false, activePlot, studyData, sweepAxis;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const fmt=(v,d=1,min=d)=>v.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:min});
function concise(v) {
  if (v===0) return "0";
  if (v>=1e6 || Math.abs(v)<.01) return v.toExponential(2);
  if (v>=1e4) return fmt(v/1000,1,0)+"k";
  return fmt(v, v<1?3:v<10?2:v<100?1:0,0);
}
function unitFor(days) {
  if(days>=730.5) return {name:"years",short:"yr",scale:365.25};
  if(days>=1) return {name:"days",short:"d",scale:1};
  if(days>=1/24) return {name:"hours",short:"h",scale:1/24};
  if(days>=1/1440) return {name:"minutes",short:"min",scale:1/1440};
  return {name:"seconds",short:"s",scale:1/86400};
}
function timeValue(days,unit=unitFor(days)){
  const value=days/unit.scale;
  return value>=1e6?fmt(value/1e6,2)+"M":value>=1e4?fmt(value/1e3,1)+"k":
    fmt(value,value>=1000?0:value<10?2:1);
}
function duration(days){
  const unit=unitFor(days);
  return timeValue(days,unit)+" "+unit.name;
}
function numberOfOrbits(n) {
  return n<1?concise(n):fmt(n,n<10?1:0);
}
function withUnit(value,unit){return value+'<small>'+unit+'</small>';}
function paintTrack(input) {
  const percent=100*(input.value-input.min)/(input.max-input.min);
  input.style.setProperty("--fill",percent+"%");
}


// Tick spacing follows the starting altitude. The arrow and the playback
// curve share the same interpolated state, including the final 120 km.
function buildTape(){
  const top=params.altitudeKm;
  const step=top>500?20:top>250?10:5;
  let ticks="";
  for(let h=120;h<top;h+=step){
    const y=tapeY(h);
    const major=h===120||(h%(step*5)===0&&y<176);
    ticks+='<path d="M'+(major?48:55)+' '+y+'H65" stroke="currentColor" opacity="'+(major?.86:.48)+'"/>';
    if(major&&y>24)ticks+='<text x="42" y="'+(y+4)+'">'+h+'</text>';
  }
  $("altimeter").innerHTML=ticks+'<text x="42" y="14">'+top+'</text><path d="M48 10h17" stroke="currentColor"/><path id="needle" d="M51 0h21 M70 0l5 -3v6z" fill="var(--orange)" stroke="var(--orange)" stroke-width="2"/>';
}
function tapeY(h){return 10+180*(params.altitudeKm-h)/(params.altitudeKm-120);}
let chartKey="altitudeKm";
const measurements=document.querySelectorAll("[data-metric]");
for(const button of measurements){
  button.onclick=()=>{
    chartKey=button.dataset.metric;
    measurements.forEach(el=>el.setAttribute("aria-pressed",el===button));
    drawChart();
  };
}

const shortNames={altitudeKm:"Altitude",massKg:"Mass",areaM2:"Area",cd:"Drag",densityScale:"Density"};
function units(key,value){
  const f=fields[key];
  return fmt(value,f.digits,0)+(f.unit?(f.unit==="×"?"":" ")+f.unit:"");
}
function chooseFactor(key){
  $("variable").value=key;
  renderStudy();
}
function setupInputs(open){
  $("lab").classList.toggle("tuning",open);
  for(const id of ["editBase","editSetup"])$(id).setAttribute("aria-expanded",open);
}
$("editSetup").onclick=() => {
  const active=$("lab").classList.contains("tuning");
  setupInputs(!active);
  if(!active)$("preset").focus({preventScroll:true});
  window.scrollTo(0,0);
};
$("editBase").onclick=() => {
  setupInputs(true);
  window.scrollTo(0,0);
  $("preset").focus({preventScroll:true});
};
$("closeSetup").onclick=()=>{
  setupInputs(false);
  (inStudy?$("editBase"):$("editSetup")).focus({preventScroll:true});
  window.scrollTo(0,0);
};
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&!$("guide").open&&$("lab").classList.contains("tuning"))$("closeSetup").click();
});

// Exponential tracks let a slider span several orders of magnitude. Numeric
// fields provide exact steps and the same bounds, including keyboard input.
function refreshField(key,write=true) {
  const f=fields[key], v=params[key];
  const input=$(key), range=$(key+"Range");
  if(write) input.value=f.digits===2?v.toFixed(2):String(v);
  range.value=f.log?Math.round(1000*Math.log(v/f.min)/Math.log(f.max/f.min)):v;
  range.setAttribute("aria-valuetext",v+" "+f.unit);
  paintTrack(range);
}
function readControl(key,value,write){
  if(!Number.isFinite(value))return;
  if(params[key]!==value){
    params[key]=value;
    $("preset").value="custom";
    update();
  }
  refreshField(key,write);
}
function initControls(){
  for(const [key,f] of Object.entries(fields)){
    const info=f.help?'<button class="hint" aria-label="About '+f.name.toLowerCase()+'" type="button" id="'+key+'Hint">'+icon("info")+'</button>':"";
    const limits=f.log?'min="0" max="1000" step="1"':'min="'+f.min+'" max="'+f.max+'" step="'+f.increment+'"';
    $("fields").insertAdjacentHTML("beforeend",`<div class="field">
      <div class="row">
        <div class="fieldLabel"><label for="${key}">${f.name}</label>${info}</div>
        <label class="edit"><input id="${key}" type="number" step="${f.increment}" min="${f.min}" max="${f.max}" required aria-label="${f.name} ${f.unit}">${f.unit}</label>
      </div>
      <input type="range" id="${key}Range" ${limits} aria-label="${f.name} slider">
      <div class="row limits"><span>${fmt(f.min,2,0)}${f.unit==="×"?"×":""}</span><span>${fmt(f.max,2,0)}${f.unit==="×"?"×":""}</span></div></div>`);
    $("variable").add(new Option(f.name,key));
    const diagram=window.experimentDiagrams?.[key]||"";
    $("factors").insertAdjacentHTML("beforeend",`<button type="button" data-factor="${key}" aria-label="${f.name}" aria-pressed="false">${diagram}<span>${shortNames[key]}</span></button>`);
    const input=$(key), range=$(key+"Range");
    if(f.log)range.onkeydown=e=>{
      const direction={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];
      if(!direction)return;
      e.preventDefault();
      // Don't let multiple adjacent slider positions round to the same
      // physical value and trap keyboard users at the low end of the scale.
      const next=params[key]+direction*Math.max(f.increment,params[key]*.01);
      readControl(key,clamp(Number(next.toFixed(f.digits)),f.min,f.max),true);
    };
    range.oninput=()=>{
      let n=range.valueAsNumber;
      if(f.log){
        const raw=f.min*(f.max/f.min)**(n/1000);
        n=Number(raw.toPrecision(3));
        n=Number(n.toFixed(f.digits));
      }
      readControl(key,clamp(n,f.min,f.max),true);
    };
    input.oninput=()=>{if(input.validity.valid)readControl(key,input.valueAsNumber,false);};
    input.onkeydown=e=>{
      if(e.key==="Enter") input.blur();
      if(e.key==="Escape"){refreshField(key);input.blur();}
    };
    input.onblur=()=>{
      const n=input.valueAsNumber;
      if(Number.isFinite(n)) readControl(key,clamp(Number(n.toFixed(f.digits)),f.min,f.max),true);
      else refreshField(key);
    };
    if(f.help) {
      const hint=$(key+"Hint"), box=$("help");
      function showHelp(){
        box.textContent=f.help;
        box.hidden=false;
        const pos=hint.getBoundingClientRect();
        box.style.left=clamp(pos.left-110,6,innerWidth-box.offsetWidth-8)+"px";
        box.style.top=(pos.top>box.offsetHeight+10?pos.top-box.offsetHeight-6:pos.bottom+6)+"px";
      }
      hint.onpointerenter=hint.onfocus=showHelp;
      hint.onblur=hint.onpointerleave=()=>box.hidden=true;
      hint.onclick=e=>{e.preventDefault();showHelp();};
    }
  }
  for(const btn of document.querySelectorAll("[data-factor]")){
    btn.onclick=()=>chooseFactor(btn.dataset.factor);
  }
  window.addEventListener("scroll",()=>$("help").hidden=true);
  document.addEventListener("keydown",e=>{if(e.key==="Escape")$("help").hidden=true;});
  document.addEventListener("pointerdown",e=>{if(!e.target.closest(".hint")) $("help").hidden=true;});
}
function loadPreset(name){
  $("preset").value=name;
  if(!presets[name])return;
  params={...presets[name]};
  Object.keys(fields).forEach(k=>refreshField(k));
  update();
}
function warning(run){
  if(run.orbits<1) return "Less than one orbit. The slow-decay approximation breaks down.";
  if(run.orbits<10) return "Rapid descent makes this estimate unreliable.";
  if(run.lifetimeDays>3652.5) return "Long extrapolation with fixed atmospheric density.";
  return "";
}
function update(){
  pause();
  result=OrbitModel.simulate(params);
  const total=result.lifetimeDays, u=unitFor(total);
  buildTape();
  $("lifetime").innerHTML=withUnit(timeValue(total,u),u.name);
  $("orbits").textContent=result.orbits<1?"Less than one orbit":numberOfOrbits(result.orbits)+" orbits";
  $("endTime").textContent=duration(total);
  $("inputResult").textContent=(inStudy?"Baseline lifetime":"Time to reentry")+" · "+duration(total);
  $("bc").innerHTML=withUnit(result.ballisticCoefficient<.01?result.ballisticCoefficient.toPrecision(2):fmt(result.ballisticCoefficient,2,0)," kg/m²");
  $("notice").textContent=warning(result);
  $("simulation").classList.toggle("uncertain",result.orbits<10);
  $("orbits").title=warning(result);
  progress=0;
  if(inStudy)renderStudy();
  else drawChart();
  display(0);
}

// Keep the numerical result independent from the illustrative camera.
function placeSatellite(h){
  if(window.spaceView) window.spaceView.sample(h,progress);
}
function display(fraction){
  progress=clamp(fraction,0,1);
  const days=progress*result.lifetimeDays, state=OrbitModel.atTime(result,days);
  const u=unitFor(result.lifetimeDays);
  const v=state.lossMDay;
  $("currentTime").textContent=(days===0?"0":timeValue(days,u))+" "+u.short;
  $("altitude").innerHTML=withUnit(fmt(state.altitudeKm,1),"km");
  $("speed").innerHTML=withUnit(fmt(state.speedKmS,3),"km/s");
  $("needle").setAttribute("transform","translate(0 "+tapeY(state.altitudeKm)+")");
  const [mantissa,power]=state.densityKgM3.toExponential(2).split("e");
  $("density").innerHTML=mantissa+'×10<sup>'+Number(power)+'</sup><small>kg/m³</small>';
  $("period").innerHTML=withUnit(fmt(state.periodMin,1),"min");
  $("loss").innerHTML=v>=1000?withUnit(concise(v/1000),"km/day"):
    withUnit(v<1?concise(v):fmt(v,1),"m/day");
  $("seek").value=Math.round(10000*progress);
  $("seek").setAttribute("aria-valuetext",timeValue(days,u)+" "+u.name+" elapsed, "+fmt(state.altitudeKm)+" km");
  paintTrack($("seek"));
  placeSatellite(state.altitudeKm);
  if(!inStudy&&activePlot&&$("marker"))moveMarker(state);
}
function playIcon(){
  const label=playing?"Pause simulation":"Play simulation";
  $("play").setAttribute("aria-label",label);
  $("play").title=label;
  $("play").innerHTML=icon(playing?"pause":"play");
}
function pause(){
  playing=false;
  cancelAnimationFrame(frame);
  playIcon();
}
function advance(now){
  const dt=Math.min(200,now-previousTime);
  previousTime=now;
  display(progress+dt*Number($("rate").value)/24000);
  if(progress>=1)pause();
  else frame=requestAnimationFrame(advance);
}
$("play").onclick=()=>{
  if(playing) return pause();
  if(progress>=1)display(0);
  previousTime=performance.now();
  playing=true;
  playIcon();
  frame=requestAnimationFrame(advance);
};
$("restart").onclick=()=>{pause();display(0);};
$("seek").oninput=e=>{pause();display(e.target.valueAsNumber/10000);};
$("preset").onchange=e=>loadPreset(e.target.value);
$("reset").onclick=()=>loadPreset("small");

$("pin").onclick=()=>{
  pinned=pinned?null:{params:{...params},result};
  $("pin").setAttribute("aria-pressed",!!pinned);
  $("pin").innerHTML=icon("pin")+(pinned?"Unpin run":"Pin run");
  $("pin").title=pinned?"Remove the comparison":"Keep this curve on the chart while changing the parameters";
  drawChart();
};
function showStudy(value){
  pause();
  inStudy=value;
  setupInputs(false);
  $("inputResult").textContent=(inStudy?"Baseline lifetime":"Time to reentry")+" · "+duration(result.lifetimeDays);
  $("simulation").hidden=value;
  $("study").hidden=!value;

  $("exportButton").title=value?"Download experiment table":"Download trajectory data";
  if(value)renderStudy();
  else {drawChart();display(progress);}
}
$("variable").onchange=()=>renderStudy();
$("guideButton").onclick=()=>{pause();$("guide").showModal();$("guide").scrollTop=0;};
$("closeGuide").onclick=()=>$("guide").close();
$("guide").onclick=e=>{
  const r=$("guide").getBoundingClientRect();
  if(e.target===$("guide")&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))$("guide").close();
};
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
