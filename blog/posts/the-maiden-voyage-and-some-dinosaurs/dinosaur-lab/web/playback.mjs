// Presentation only: the solver trace and exported results remain unchanged.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const COLLAPSE_SECONDS=1.2;
export const COLLAPSE_PRESET=Object.freeze({skull:1.3,ribs:1.2,femur:1,distal:1,softness:.8,budget:.05,speed:1});
export function loadColor(force,budget) {
  const ratio=force.demand/Math.max(1,budget);
  return ratio>=1?'#df806d':ratio>=.7?'#d8b66a':'#a0c79a';
}
export function motionFrame(result,time,{reduced=false}={}) {
  const t=Math.max(0,Number(time)||0),end=result.metrics.elapsed;
  let lo=0,hi=result.trace.length-1;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(result.trace[mid].t<=t)lo=mid;else hi=mid-1;}
  const sample=result.trace[lo];
  const u=result.metrics.falls&&t>=end?(reduced?1:clamp((t-end)/COLLAPSE_SECONDS,0,1)):0;
  const collapse=1-(1-u)**3;
  const landingHeight=Math.max(37*result.model.ribs+18,35*result.model.skull+15)/110;
  return {sample,collapse,hipHeight:sample.z+(landingHeight-sample.z)*collapse,
    neckDrop:145*collapse,angle:.08*collapse,
    done:t>=end+(result.metrics.falls?COLLAPSE_SECONDS:0)||(reduced&&t>=end)};
}
