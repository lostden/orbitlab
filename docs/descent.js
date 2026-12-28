// One position drives the camera, the captions, telemetry and fragmentation.
// The first three intervals sample the baseline. The last three are an
// illustration, with no model time or extrapolation of the density table.
(function(){
  "use strict";
  const limit=x=>Math.min(1,Math.max(0,x));
  const smooth=x=>limit(x)**2*(3-2*limit(x));
  // Monotonic cubic interpolation: pass through the marks without a camera
  // stop at every one, but never overshoot the end of a dive.
  function track(p,keys){
    const i=Math.min(keys.length-2,Math.floor(p)),u=p-i;
    const a=keys[i],b=keys[i+1],d=b-a;
    const slope=(x,y)=>x*y<=0?0:2*x*y/(x+y);
    const s=i?slope(a-keys[i-1],d):d;
    const e=i+2<keys.length?slope(d,keys[i+2]-b):d;
    return a+d*smooth(u)+u*(1-u)*((1-u)*s-u*e);
  }

  function sample(position,baseline){
    const p=6*limit(position/6);
    const burn=limit((p-3)/3);
    // Solar arrays start to detach near 100 km. The central structure opens
    // near 80 km. The fictional camera continues after the last visible part.
    const h=p>3?120-75*burn:track(p,[400,350,200,120]);
    let days=null;
    if(p<=3){
      const points=baseline.points;
      const j=(400-h)*2; // 0.5 km samples, interpolated in altitude
      const lo=Math.floor(j),hi=Math.min(points.length-1,lo+1);
      days=points[lo].days+(points[hi].days-points[lo].days)*(j-lo);
    }
    return {p,h,burn,days,heat:smooth(burn/.23)*(1-smooth((burn-.77)/.16))};
  }
  // Use elapsed time rather than a fixed number of frames. A fast fling
  // still takes the camera through the breakup instead of skipping over it.
  function follow(p,target,dt){
    const step=Math.min(.09,Math.max(0,dt));
    const d=target-p;
    if(Math.abs(d)<.0005)return target;
    return p+Math.sign(d)*Math.min(Math.abs(d)*(1-Math.exp(-step*13)),step*2.45);
  }
  const api={sample,track,follow};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else window.Descent=api;
})();
