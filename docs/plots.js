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
  const left=Math.max(48,27+Math.max(...yticks.map(t=>tickText(t).length))*7.3);
  const right=width-Math.max(15,(tickText(xticks.at(-1)??xmax).length*3.8)+4);
  const top=13,bottom=height-44;
  const transform=v=>log?Math.log10(v):v;
  const x=v=>left+(v-xmin)*(right-left)/(xmax-xmin);
  const y=v=>bottom-(transform(v)-transform(ymin))*(bottom-top)/(transform(ymax)-transform(ymin));
  const inverse=px=>xmin+clamp((px-left)/(right-left),0,1)*(xmax-xmin);
  let svg="";
  for(const t of xticks){
    svg+=line(x(t),bottom,x(t),bottom+4,'class="tick"');
    svg+=label(x(t),bottom+20,tickText(t));
  }
  for(const t of yticks){
    svg+=line(left,y(t),right,y(t));
    svg+=label(left-9,y(t)+4,tickText(t),"","end");
  }
  svg+=line(left,bottom,right,bottom);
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
  const key=chartKey,metric=metrics[key];
  $("traceLabel").textContent=metric.label+" over time";
  const runs=pinned?[result,pinned.result]:[result];
  const maxDays=Math.max(...runs.map(r=>r.lifetimeDays));
  const unit=unitFor(maxDays), ux=maxDays/unit.scale;
  const dx=niceStep(ux,Math.max(2,Math.floor((w-90)/86)));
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
    if(key==="altitudeKm")marks=marks.filter(t=>t>120+(ymax-120)*.095);
  }
  const ax=axes(w,h,[0,xmax,lo,hi],ticks(0,xmax,dx),marks,"Elapsed time ("+unit.name+")",
    metric.label+" ("+metric.unit+(metric.log?", log":"")+")",metric.log);
  const x=d=>ax.x(d/unit.scale),y=ax.y;
  const path=plotLine(result,x,y,key);
  const endX=x(result.lifetimeDays);
  let svg=ax.svg;
  if(key==="altitudeKm"){
    svg+=line(ax.left,y(120),ax.right,y(120),'stroke="var(--peach)" stroke-opacity=".85" stroke-dasharray="6 5"');
    svg+=label(ax.left+6,y(120)-6,"120 km",'class="reentry"',"start");
  }
  svg+=`<path d="${path}" stroke="var(--aqua)" stroke-linejoin="round" stroke-width="2.1" fill="none"/>`;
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
  const names={altitudeKm:"Altitude",massKg:"Mass",areaM2:"Area",cd:"Drag coeff.",densityScale:"Density"};
  $("variableName").textContent=names[key];
  $("ledgerTitle").textContent=studyData.length+" runs";
  $("baseline").innerHTML='<b>Baseline</b>'+Object.keys(fields).map(k=>
    '<span>'+(k==="cd"?"C<sub>D</sub> ":"")+units(k,params[k])+(k==="densityScale"?" density":"")+'</span>'
  ).join("");
  for(const btn of document.querySelectorAll("[data-factor]")){
    btn.setAttribute("aria-pressed",btn.dataset.factor===key);
  }
  $("rows").innerHTML=studyData.map((row,i)=>{
    const current=row.value===base;
    const name=units(key,row.value);
    return `<tr data-index="${i}" class="${current?"active":""}">
      <td><button data-row="${i}" aria-label="Compare ${f.name.toLowerCase()} ${name}${current?", baseline":""}" aria-pressed="false">${name}${current?'<span class="ref">Base</span>':""}</button></td>
      <td>${duration(row.days)}</td>
      <td>${row.ratio<.001||row.ratio>=1e4?row.ratio.toExponential(1):fmt(row.ratio,row.ratio<.01?4:2)}×</td>
      <td>${numberOfOrbits(row.n)}</td></tr>`;
  }).join("");
  // Compare against a concrete change. When a control is close to an end
  // stop, choose a neighbour on the other side of the reference.
  const wanted=key==="altitudeKm"?base+50:base*2;
  const target=wanted<=f.max?wanted:(key==="altitudeKm"?base-50:base*.5);
  const other=studyData.filter(d=>d.value!==base);
  const best=other.reduce((a,b)=>Math.abs(b.value-target)<Math.abs(a.value-target)?b:a);
  selectRun(studyData.indexOf(best));
}

let selectedRun=0;
function selectRun(index){
  selectedRun=index;
  const key=$("variable").value, ref=result.lifetimeDays,row=studyData[index];
  const change=row.days-ref, higher=change>0;
  const delta=Math.abs(change),u=unitFor(delta),amount=delta/u.scale;
  const length=(amount>=1e4?timeValue(delta,u):fmt(amount,amount>=10?1:2,0))+" "+u.name;
  const value=units(key,row.value);
  const measure=value.replace(" "," ");
  const setting={
    altitudeKm:"At "+measure,
    massKg:"At "+measure,
    areaM2:"With "+measure+" facing the airflow",
    cd:"With a drag coefficient of "+measure,
    densityScale:"At "+measure+" the reference density"
  }[key];
  const explanation={
    altitudeKm:"Higher orbits pass through thinner air. The satellite loses less energy to drag on each revolution.",
    massKg:"With the same area and orbit, the drag force stays the same. A heavier satellite decelerates more slowly.",
    areaM2:"A larger cross section intercepts more air. Doubling the exposed area halves the modeled lifetime.",
    cd:"The drag coefficient scales the force from the airflow. Doubling it halves the modeled lifetime.",
    densityScale:"The density multiplier applies at every altitude. Twice the density means twice the drag at the same speed."
  }[key];
  const conclusion=higher?" stays in orbit <em>"+length+" longer":" reenters <em>"+length+" sooner";
  $("studyQuestion").innerHTML=delta?setting+", the satellite"+conclusion+"</em>.":
    "The baseline satellite stays in orbit for <em>"+duration(ref)+"</em>.";
  $("comparisonNote").innerHTML=delta?"<b>"+value+"</b> &nbsp; "+duration(row.days)+" vs. "+duration(ref)+" at baseline.":"This is the baseline for all "+studyData.length+" runs.";
  $("finding").textContent=explanation+(studyData.some(d=>d.n<10)?" Estimates below ten orbits are unreliable.":"")+(studyData.some(d=>d.days>3652.5)?" Results beyond ten years assume the same atmosphere throughout.":"");
  for(const element of document.querySelectorAll("#rows [data-row]")){
    const active=Number(element.dataset.row)===index;
    element.setAttribute("aria-pressed",active);
    element.closest("tr").classList.toggle("selected",active);
  }
  $("loadRun").title="Open "+value+" in the simulator";
  drawStudy();
}
$("rows").onclick=e=>{
  const row=e.target.closest("tr[data-index]");
  if(row)selectRun(Number(row.dataset.index));
};
$("loadRun").onclick=()=>{
  params={...studyData[selectedRun].settings};
  $("preset").value=Object.keys(presets).find(k=>Object.keys(fields).every(f=>params[f]===presets[k][f]))||"custom";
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
  // Label sampled inputs, beginning with the current setting. Keep space
  // between labels by checking them against the available plot width.
  const xMarks=[params[key]];
  const room=Math.max(120,w-106);
  const values=studyData.map(d=>d.value);
  for(const v of [studyData[selectedRun].value,min,max,...values]){
    if(xMarks.every(t=>Math.abs(t-v)*room/(max-min)>Math.max(38,(tickText(t).length+tickText(v).length)*3.8+12))){
      xMarks.push(v);
    }
  }
  xMarks.sort((a,b)=>a-b);
  let lo=0,hi,marks;
  if(log){
    const low=Math.floor(Math.log10(a)),high=Math.ceil(Math.log10(b));
    lo=10**low;hi=10**high;
    marks=ticks(low,high,Math.ceil((high-low)/5)).map(v=>10**v);
  }else{
    const dy=niceStep(b*1.08,5);
    hi=Math.ceil(b*1.08/dy)*dy;
    marks=ticks(0,hi,dy);
  }
  const ax=axes(w,h,[min,max,lo,hi],xMarks,marks,f.name+(f.unit?" ("+f.unit+")":""),
    "Lifetime ("+unit.name+(log?", log scale":"")+")",log);
  const {x,y}=ax;
  const coords=studyData.map((row,i)=>[x(row.value),y(times[i])]);
  const ref=studyData.findIndex(row=>row.value===params[key]);
  const start=Math.min(ref,selectedRun),end=Math.max(ref,selectedRun);
  const path=points=>points.map(p=>p.join(",")).join(" ");
  let svg=ax.svg+`<polyline points="${path(coords)}" fill="none" stroke="#a0afc5" stroke-width="1.7"/>`;
  if(start!==end)svg+=`<polyline points="${path(coords.slice(start,end+1))}" fill="none" stroke="var(--trace)" stroke-width="2.5"/>`;
  let labels="";
  const placed=[];
  coords.forEach(([cx,cy],i)=>{
    const base=i===ref,selected=i===selectedRun;
    const ink=selected?"var(--trace)":base?"var(--ink)":"#aab8ca";
    if(base||selected){
      svg+=line(cx,cy,cx,ax.bottom,'stroke="'+ink+'" opacity=".55" stroke-dasharray="3 4"');
      const name=duration(studyData[i].days);
      const half=name.length*3.65;
      const center=clamp(cx,ax.left+half,w-half-4);
      const candidates=[-16,26,-34,44,-52,62].map(offset=>cy+offset)
        .filter(y=>y>=ax.top && y<=ax.bottom-2);
      const free=y=>placed.every(([x0,y0,pad])=>Math.abs(x0-center)>half+pad+9||Math.abs(y0-y)>21);
      const clear=y=>coords.every(([x0,y0])=>Math.abs(x0-center)>half+3||Math.abs(y-4-y0)>11);
      const ty=candidates.find(y=>free(y)&&clear(y))??candidates.find(free)??candidates[0];
      if(Math.abs(ty-cy)>29){
        svg+=line(cx,cy,center,ty-4,'stroke="'+ink+'" opacity=".5"');
      }
      placed.push([center,ty,half]);
      labels+=label(center,ty,name,'class="direct'+(base&&!selected?" base":"")+'"');
    }
    svg+=`<circle cx="${cx}" cy="${cy}" r="${base||selected?5.5:3.8}" fill="${base||selected?ink:"var(--sky)"}" stroke="${ink}" stroke-width="1.7"/>`;
    if(selected)svg+=`<circle cx="${cx}" cy="${cy}" r="9" stroke="${ink}" opacity=".75" fill="none"/>`;
  });
  $("sweepChart").innerHTML=svg+labels;
  $("sweepChart").setAttribute("aria-label",f.name+" against lifetime. "+$("studyQuestion").textContent+" Values and controls follow in the runs table.");
  $("sweepTip").hidden=true;
  sweepAxis=coords;
}
function nearestRun(e){
  const [px]=pointerPosition(e,$("sweepChart"));
  return sweepAxis.reduce((closest,p,i)=>Math.abs(p[0]-px)<Math.abs(sweepAxis[closest][0]-px)?i:closest,0);
}
$("sweepChart").onclick=e=>{if(sweepAxis)selectRun(nearestRun(e));};
$("sweepChart").onpointermove=e=>{
  if(!sweepAxis||e.pointerType==="touch")return;
  const index=nearestRun(e);
  const row=studyData[index];
  tooltip($("sweepTip"),units($("variable").value,row.value)+"<br><b>"+duration(row.days)+"</b>",$("sweepPlot"),...sweepAxis[index]);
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
