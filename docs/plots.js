"use strict";
// All axes here are computed from the data. Only density and altitude-loss
// rate use logarithms. Labels and CSV values always display physical units.
const metrics={
  altitudeKm: {label:"Altitude",unit:"km",digits:1},
  speedKmS: {label:"Orbital speed",unit:"km/s",digits:3},
  lossMDay: {label:"Decay rate",unit:"m/day",log:true},
  densityKgM3: {label:"Air density",unit:"kg/m³",log:true},
  periodMin: {label:"Orbit period",unit:"min",digits:2}
};
function niceStep(span,count) {
  const raw=span/count;
  const p=10**Math.floor(Math.log10(raw));
  return p*[1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v>=raw/p-1e-8);
}
function ticks(start,end,step) {
  const a=[];
  for(let i=Math.ceil(start/step-1e-6);i<=end/step+.000001;i++)a.push(Number((i*step).toPrecision(10)));
  return a;
}
function tickText(n) {
  if(n!==0&&(Math.abs(n)<.001||Math.abs(n)>=1e6))return Number(n.toPrecision(3)).toExponential();
  if(Math.abs(n)>9999)return fmt(n/1000,2,0)+"k";
  return fmt(n,5,0);
}
function line(x1,y1,x2,y2,style='class="grid"'){
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${style}/>`;
}
function label(x,y,text,style="",anchor="middle"){
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" ${style}>${text}</text>`;
}
function axes(width,height,domain,xticks,yticks,xLabel,yLabel,log=false){
  const [xmin,xmax,ymin,ymax]=domain;
  const left=Math.max(55,31+Math.max(...yticks.map(t=>tickText(t).length))*7.1), right=width-17;
  const top=12,bottom=height-47;
  const transform=v=>log?Math.log10(v):v;
  const x=v=>left+(v-xmin)*(right-left)/(xmax-xmin);
  const y=v=>bottom-(transform(v)-transform(ymin))*(bottom-top)/(transform(ymax)-transform(ymin));
  const inverse=px=>xmin+clamp((px-left)/(right-left),0,1)*(xmax-xmin);
  let svg="";
  for(const t of xticks){
    svg+=line(x(t),top,x(t),bottom);
    svg+=label(x(t),bottom+20,tickText(t));
  }
  for(const t of yticks){
    svg+=line(left,y(t),right,y(t));
    svg+=label(left-11,y(t)+4,tickText(t),"","end");
  }
  svg+=label((left+right)/2,height-3,xLabel,'class="axis"');
  svg+=label(0,0,yLabel,'class="axis" transform="translate(11 '+(top+bottom)/2+') rotate(-90)"');
  return {x,y,left,right,bottom,top,svg,inverse};
}
function plotLine(run,x,y,key){
  return run.points.map((p,i)=>(i?"L":"M")+x(p.days).toFixed(3)+" "+y(p[key]).toFixed(3)).join("");
}
function drawChart(){
  if(inStudy||!result)return;
  $("hover").hidden=true;
  const comparison=$("comparison");
  comparison.hidden=!pinned;
  if(pinned){
    const differences=Object.keys(fields).filter(k=>params[k]!==pinned.params[k]);
    const summary=differences.map(k=>fields[k].name+" "+pinned.params[k]+fields[k].unit+" → "+params[k]+fields[k].unit).join(" · ");
    comparison.innerHTML="<b>━ Current · "+duration(result.lifetimeDays)+"</b><span>┄ Pinned · "+duration(pinned.result.lifetimeDays)+"</span><small>"+(summary||"Adjust a parameter to compare runs.")+"</small>";
  }
  const w=$("plot").clientWidth, h=$("plot").clientHeight;
  if(!w||!h)return;
  const key=$("metric").value,metric=metrics[key];
  const runs=pinned?[result,pinned.result]:[result];
  const maxDays=Math.max(...runs.map(r=>r.lifetimeDays));
  const unit=unitFor(maxDays), ux=maxDays/unit.scale;
  const dx=niceStep(ux,Math.max(3,Math.floor((w-90)/86)));
  const xmax=dx*Math.ceil(ux/dx-1e-8);
  const bounds=runs.flatMap(r=>[r.points[0][key],r.points.at(-1)[key]]);
  const ymin=Math.min(...bounds), ymax=Math.max(...bounds);
  let lo,hi,marks;
  if(metric.log){
    const a=Math.floor(Math.log10(ymin)),b=Math.ceil(Math.log10(ymax));
    lo=10**a;hi=10**b;
    marks=ticks(a,b,Math.ceil((b-a)/5)).map(e=>10**e);
  }else{
    const step=niceStep(ymax-ymin,Math.max(3,Math.floor((h-52)/30)));
    lo=key==="altitudeKm"?Math.max(0,120-(ymax-120)*.085):Math.floor(ymin/step)*step;
    hi=key==="altitudeKm"?ymax+(ymax-120)*.04:Math.ceil(ymax/step)*step;
    marks=ticks(lo,hi,step);
    if(key==="altitudeKm")marks=marks.filter(t=>t>140||t<110);
  }
  const ax=axes(w,h,[0,xmax,lo,hi],ticks(0,xmax,dx),marks,"Elapsed time ("+unit.name+")",
    metric.label+" ("+metric.unit+(metric.log?", log":"")+")",metric.log);
  const x=d=>ax.x(d/unit.scale),y=ax.y;
  const path=plotLine(result,x,y,key);
  const endX=x(result.lifetimeDays);
  let svg=`<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff8b4e" stop-opacity=".22"/><stop offset="1" stop-color="#ffa378" stop-opacity=".015"/></linearGradient></defs>`;
  svg+=ax.svg;
  svg+=`<path d="${path} L${endX} ${ax.bottom} L${ax.left} ${ax.bottom}Z" fill="url(#shade)"/>`;
  if(key==="altitudeKm"){
    svg+=line(ax.left,y(120),ax.right,y(120),'stroke="var(--peach)" stroke-opacity=".85" stroke-dasharray="6 5"');
    svg+=label(ax.left+9,y(120)-8,"Reentry · 120 km",'class="reentry"',"start");
  }
  svg+=`<path d="${path}" stroke="var(--aqua)" stroke-linejoin="round" stroke-width="2.5" fill="none"/>`;
  if(pinned)svg+=`<path d="${plotLine(pinned.result,x,y,key)}" stroke="var(--blue)" stroke-width="2" stroke-dasharray="5 5" fill="none"/>`;
  svg+=`<circle r="4" cx="${endX}" cy="${y(result.points.at(-1)[key])}" fill="${key==="altitudeKm"?"var(--peach)":"var(--aqua)"}"/>
    <path id="cursorLine" stroke="var(--aqua)" opacity=".48" stroke-dasharray="4 4" fill="none"/>
    <g id="marker"><circle r="9" fill="#ffb58a" opacity=".18"/><circle r="4.6" fill="var(--aqua)" stroke="#0c1b20" stroke-width="1.4"/></g>
    <line id="probe" y1="${ax.top}" y2="${ax.bottom}" opacity="0" stroke="#b3c7d7"/> `;
  $("chart").innerHTML=svg;
  $("chart").setAttribute("aria-label",metric.label+" against elapsed time. "+duration(result.lifetimeDays)+" until 120 km.");
  activePlot={...ax,key,x,unit,maxDays};
  moveMarker(OrbitModel.atTime(result,progress*result.lifetimeDays));
}
function moveMarker(state){
  const {x,y,key,bottom}=activePlot;
  const px=x(state.days), py=y(state[key]);
  $("marker").setAttribute("transform","translate("+px+" "+py+")");
  $("cursorLine").setAttribute("d",progress===0?"":"M"+px+" "+py+"V"+bottom);
}
function tooltip(box,html,container,x,y){
  box.innerHTML=html;
  box.hidden=false;
  const left=x+box.offsetWidth+20>container.clientWidth?x-box.offsetWidth-10:x+12;
  box.style.left=clamp(left,0,container.clientWidth-box.offsetWidth)+"px";
  box.style.top=clamp(y-box.offsetHeight/2,0,container.clientHeight-box.offsetHeight)+"px";
}
function pointerPosition(e,svg){
  const r=svg.getBoundingClientRect();
  return [e.clientX-r.left,e.clientY-r.top];
}
function hideProbe(){
  $("hover").hidden=true;
  if($("probe"))$("probe").setAttribute("opacity",0);
}
$("chart").onpointerleave=hideProbe;
$("chart").onpointermove=e=>{
  const [px,py]=pointerPosition(e,$("chart"));
  const {key,unit,inverse,top,bottom,left,right,maxDays}=activePlot;
  if(px<left||px>right||py<top-6||py>bottom||inverse(px)*unit.scale>maxDays+.000001)return hideProbe();
  const days=inverse(px)*unit.scale;
  $("probe").setAttribute("x1",px);
  $("probe").setAttribute("x2",px);
  $("probe").setAttribute("opacity",".55");
  const m=metrics[key];
  const read=r=>{
    if(days>r.lifetimeDays)return "Reached 120 km";
    const n=OrbitModel.atTime(r,days)[key];
    return (m.log?n.toExponential(3):fmt(n,m.digits))+" "+m.unit;
  };
  let body=timeValue(days,unit)+" "+unit.name+"<br><b>"+(pinned?"Current · ":"")+read(result)+"</b>";
  if(pinned)body+='<br><span style="color:var(--blue)">Pinned · '+read(pinned.result)+'</span>';
  tooltip($("hover"),body,$("plot"),px,py);
};
$("chart").onclick=e=>{
  const [px,py]=pointerPosition(e,$("chart"));
  const a=activePlot;
  if(px<a.left-5||py>a.bottom+5)return;
  pause();
  display(a.inverse(px)*a.unit.scale/result.lifetimeDays);
};

// A one-variable experiment is anchored on the current input, including at
// the supported bounds. Insert the exact baseline alongside rounded samples.
function renderStudy(){
  if(!inStudy)return;
  const key=$("variable").value,f=fields[key],base=params[key];
  const values=new Set([base]);
  const samples=key==="altitudeKm"?[-150,-100,-50,-25,25,50,100,150].map(v=>base+v):
    [.25,.5,.75,1.25,1.5,2,3,4].map(v=>base*v);
  for(const value of samples)values.add(clamp(Number(value.toFixed(f.digits)),f.min,f.max));
  const sorted=Array.from(values).sort((a,b)=>a-b);
  studyData=sorted.map(value=>{
    const settings={...params,[key]:value};
    const run=OrbitModel.simulate(settings);
    return {settings,value,days:run.lifetimeDays,n:run.orbits,ratio:run.lifetimeDays/result.lifetimeDays};
  });
  const strong=studyData.some(row=>row.n<10);
  const main=key==="altitudeKm"?"The thinner air at higher altitudes slows the descent. Equal changes in altitude can produce very different lifetime gains.":
    key==="massKg"?"At a fixed area, lifetime is proportional to satellite mass. The same drag force slows a heavier satellite less.":
    "Lifetime is inversely proportional to "+f.name.toLowerCase()+". Multiplying this input by a factor divides lifetime by the same factor.";
  $("finding").textContent=main+(strong?" Values below 10 orbits indicate rapid descent and may be unreliable.":"");
  $("studyQuestion").textContent="How does "+f.name.toLowerCase()+" affect time to 120 km? Each run holds the other four inputs fixed.";
  $("variableName").textContent=f.name;
  $("rows").innerHTML=studyData.map((row,i)=>{
    const current=row.value===base;
    return `<tr class="${current?"active":""}">
      <td>${fmt(row.value,f.digits,0)} ${f.unit}</td>
      <td>${duration(row.days)}</td>
      <td>${fmt(row.ratio,row.ratio<.01?4:2)}×</td>
      <td>${numberOfOrbits(row.n)}</td>
      <td>${current?"Current":'<button data-row="'+i+'">Load</button>'}</td></tr>`;
  }).join("");
  drawStudy();
}
$("rows").onclick=e=>{
  const button=e.target.closest("[data-row]");
  if(!button)return;
  params={...studyData[button.dataset.row].settings};
  $("preset").value="custom";
  Object.keys(fields).forEach(k=>refreshField(k));
  update();
  location.hash="simulator";
};
function drawStudy(){
  const w=$("sweepPlot").clientWidth,h=$("sweepPlot").clientHeight;
  if(!w||!h||!studyData)return;
  const key=$("variable").value,f=fields[key],min=studyData[0].value,max=studyData.at(-1).value;
  const unit=unitFor(result.lifetimeDays);
  const times=studyData.map(row=>row.days/unit.scale);
  const a=Math.min(...times),b=Math.max(...times);
  const log=b/a>25;
  const step=niceStep(max-min,Math.max(3,Math.floor((w-70)/70)));
  let lo=0,hi,marks;
  if(log){
    const low=Math.floor(Math.log10(a)),high=Math.ceil(Math.log10(b));
    lo=10**low;hi=10**high;
    marks=ticks(low,high,Math.ceil((high-low)/5)).map(v=>10**v);
  }else{
    const dy=niceStep(b,5);
    hi=Math.ceil(b/dy)*dy;
    marks=ticks(0,hi,dy);
  }
  const ax=axes(w,h,[min,max,lo,hi],ticks(min,max,step),marks,f.name+(f.unit?" ("+f.unit+")":""),
    "Lifetime ("+unit.name+(log?", log":"")+")",log);
  const {x,y}=ax;
  const coords=studyData.map((row,i)=>[x(row.value),y(times[i])]);
  let svg=ax.svg+`<polyline points="${coords.map(p=>p.join(",")).join(" ")}" fill="none" stroke="var(--aqua)" stroke-width="2.5"/>`;
  coords.forEach(([cx,cy],i)=>{
    const current=studyData[i].value===params[key];
    svg+=`<circle cx="${cx}" cy="${cy}" r="${current?6:4}" fill="${current?"var(--aqua)":"var(--panel)"}" stroke="${current?"#fff":"var(--aqua)"}" stroke-width="2"/>`;
  });
  $("sweepChart").innerHTML=svg;
  $("sweepTip").hidden=true;
  sweepAxis=coords;
}
$("sweepChart").onpointermove=e=>{
  const [px]=pointerPosition(e,$("sweepChart"));
  const index=sweepAxis.reduce((closest,p,i)=>Math.abs(p[0]-px)<Math.abs(sweepAxis[closest][0]-px)?i:closest,0);
  const row=studyData[index],f=fields[$("variable").value];
  tooltip($("sweepTip"),row.value+" "+f.unit+"<br><b>"+duration(row.days)+"</b>",$("sweepPlot"),...sweepAxis[index]);
};
$("sweepChart").onpointerleave=()=>$("sweepTip").hidden=true;

function downloadCsv(){
  const settings=["initial_altitude_km","mass_kg","area_m2","cd","density_scale"];
  const values=p=>[p.altitudeKm,p.massKg,p.areaM2,p.cd,p.densityScale];
  const data=[];
  if(inStudy){
    data.push([...settings,"lifetime_days","relative_lifetime","orbits","rapid_descent_under_10_orbits"]);
    for(const row of studyData)data.push([...values(row.settings),row.days,row.ratio,row.n,row.n<10]);
  }else{
    data.push(["run",...settings,"elapsed_days","altitude_km","speed_km_s","period_min","density_kg_m3","altitude_loss_m_day","orbits"]);
    function append(name,config,run){
      for(const p of run.points)data.push([name,...values(config),p.days,p.altitudeKm,p.speedKmS,p.periodMin,p.densityKgM3,p.lossMDay,p.orbits]);
    }
    append("current",params,result);
    if(pinned)append("pinned",pinned.params,pinned.result);
  }
  const content=data.map(row=>row.join(",")).join("\r\n")+"\r\n";
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));
  link.download="orbitlab-"+(inStudy?"experiment-"+$("variable").value:"trajectory")+".csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}
$("exportButton").onclick=downloadCsv;
initControls();
loadPreset("small");
new ResizeObserver(()=>{
  if(inStudy)drawStudy();
  else {drawChart();placeSatellite(OrbitModel.atTime(result,progress*result.lifetimeDays).altitudeKm);}
}).observe($("simulation"));
new ResizeObserver(()=>{if(!inStudy)drawChart();}).observe($("plot"));
new ResizeObserver(()=>{if(inStudy)drawStudy();}).observe($("sweepPlot"));
