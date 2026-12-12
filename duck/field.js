// Smooth union of local ellipsoids. The distance bound is conservative outside
// each lobe; the same polynomial weights carry its feather colour into the join.
export function smin(a,b,k){
  const h=Math.max(k-Math.abs(a-b),0)/k;
  return Math.min(a,b)-h*h*k*.25;
}
export function lobe(x,y,z,rx,ry,rz,k=0,brown=0,green=0,tilt=0){
  return {x,y,z,ix:1/rx,iy:1/ry,iz:1/rz,m:Math.min(rx,ry,rz),c:Math.cos(tilt),s:Math.sin(tilt),k,brown,green};
}
export function field(parts,x,y,z,colour){
  let a=Infinity,br=0,gr=0;
  for(let i=0;i<parts.length;i++){
    const p=parts[i],dx=x-p.x,dy=y-p.y;
    const u=(p.c*dx+p.s*dy)*p.ix,v=(p.c*dy-p.s*dx)*p.iy,w=(z-p.z)*p.iz;
    const d=(Math.sqrt(u*u+v*v+w*w)-1)*p.m;
    if(!i){a=d;br=p.brown;gr=p.green;continue;}
    if(colour){const h=Math.min(1,Math.max(0,.5+(a-d)*.5/p.k));br+=(p.brown-br)*h;gr+=(p.green-gr)*h;}
    a=smin(a,d,p.k);
  }
  if(colour){colour[0]=br;colour[1]=gr;}
  return a;
}
