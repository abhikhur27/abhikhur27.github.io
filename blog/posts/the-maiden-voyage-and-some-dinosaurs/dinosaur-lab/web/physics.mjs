import anatomy from './morphology.mjs';
export const DEFAULTS = Object.freeze({skull:1,ribs:1,femur:1,distal:1,softness:0,budget:1,speed:.8});
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
export function createModel(input={}) {
  const p={...DEFAULTS,...input};
  for(const key of Object.keys(DEFAULTS)) {
    const bounds = key==='softness'?[0,1]:key==='speed'?[0,2]:key==='budget'?[.02,2]:[.6,1.5];
    if(!Number.isFinite(p[key])||p[key]<bounds[0]||p[key]>bounds[1]) throw new RangeError(`Invalid ${key}`);
  }
  const m0=anatomy.published_mass_kg;
  const skullExtra=m0*anatomy.skull_fraction*(p.skull**3-1);
  // Source hull groups torso, pelvis and tail: this width is explicitly a proxy.
  const torsoExtra=m0*anatomy.body_fraction*(p.ribs**2-1);
  const legExtra=m0*anatomy.leg_fraction*((p.femur+p.distal)/2-1);
  const mass=m0+skullExtra+torsoExtra+legExtra;
  const com=(m0*anatomy.source_com_m+skullExtra*anatomy.source_head_x_m+torsoExtra*anatomy.source_body_x_m)/mass;
  const femur=anatomy.published_femur_m*p.femur;
  const distal=anatomy.distal_proxy_m*p.distal;
  const length=(femur+distal)*.95;
  // Controller gains/budgets fixed to baseline, not silently upgraded with heavier anatomy.
  const legK=12*m0*9.81/1.6;
  const groundK=(2e6)*(1-p.softness)+(1.5e4)*p.softness;
  const stiffness=1/(1/legK+1/groundK);
  const damping=.22*2*Math.sqrt(stiffness*mass/2);
  return {...p,mass,com,femur,distal,length,legK,stiffness,groundK,damping,
    staticSink:mass*9.81/(2*groundK),torqueBudget:p.budget*m0*9.81*1.6*.45,
    forceBudget:2.5*m0*9.81};
}
export function integrate(s,force,mass,dt) {
  const vx=s.vx+force.x/mass*dt;
  const vz=s.vz+(force.z/mass-9.81)*dt;
  return {...s,x:s.x+vx*dt,z:s.z+vz*dt,vx,vz};
}
export function solveKnee(hip,foot,a,b) {
  const dx=foot.x-hip.x,dz=foot.z-hip.z,d=Math.hypot(dx,dz);
  const reachable=d<=a+b&&d>=Math.abs(a-b)&&d>1e-9;
  const distance=clamp(d,Math.abs(a-b)+1e-8,a+b-1e-8);
  const along=(a*a-b*b+distance*distance)/(2*distance);
  const side=Math.sqrt(Math.max(0,a*a-along*along));
  const ux=dx/(d||1),uz=dz/(d||1);
  return {x:hip.x+along*ux-side*uz,z:hip.z+along*uz+side*ux,reachable};
}
export function springForce(m,hip,foot) {
  // Measure total compression from undeformed ground. Using foot.z here as well
  // would double-count the compliance already included in the series stiffness.
  const dx=hip.x-foot.x,dz=hip.z,dist=Math.hypot(dx,dz);
  const ux=dx/(dist||1),uz=dz/(dist||1);
  const effective=1/(1/m.legK+uz*uz/m.groundK);
  const radial=hip.vx*ux+hip.vz*uz;
  const axial=Math.max(0,effective*(m.length-dist)-m.damping*radial);
  return {x:axial*ux,z:axial*uz};
}
export function simulate(input={},seconds=8) {
  if(!Number.isFinite(seconds)||seconds<=0||seconds>30) throw new RangeError('Duration must be in (0,30]');
  const m=createModel(input),dt=1/500,period=.85,duty=.68;
  let s={x:0,z:Math.max(m.length*.7,m.length-m.mass*9.81/(2*m.stiffness)),vx:0,vz:0};
  const feet=[{x:.06,z:0,stance:true,last:0},{x:-.12,z:0,stance:true,last:0}];
  let saturated=0,samples=0,peakForce=0,peakTorque=0,work=0,falls=false,reachViolations=0;
  let elapsed=0,lastForces=[{x:0,z:0,demand:0},{x:0,z:0,demand:0}];
  const snapshot=t=>({...s,t,feet:feet.map(f=>({x:f.x,z:f.z,stance:f.stance})),forces:lastForces.map(f=>({...f}))});
  let trace=[snapshot(0)];
  for(let step=0;step<Math.ceil(seconds/dt);step++) {
    const t=step*dt;
    let force={x:0,z:0},frameForces=[];
    for(let i=0;i<2;i++) {
      const phase=(t/period+i*.5)%1,stance=phase<duty,foot=feet[i];
      if(stance&&!foot.stance) {
        foot.x=s.x-m.com+s.vx*period*duty*.5+.12*(s.vx-m.speed);
        foot.z=0; foot.last=t;
      }
      if(!stance&&foot.stance) {foot.from=foot.x;foot.takeoff=t;}
      foot.stance=stance;
      let fx=0,fz=0,demand=0;
      const hip={x:s.x-m.com,z:s.z};
      if(stance) {
        const spring=springForce(m,{...hip,vx:s.vx,vz:s.vz},foot);
        fx=spring.x;fz=spring.z;
        // Tangential velocity feedback is a bounded motor command, not prescribed motion.
        fx+=m.mass*2*(m.speed-s.vx);
        fx=clamp(fx,-.8*fz,.8*fz);
        const knee=solveKnee(hip,foot,m.femur,m.distal);
        const hipTorque=Math.abs((foot.x-hip.x)*fz-(foot.z-hip.z)*fx);
        const kneeTorque=Math.abs((foot.x-knee.x)*fz-(foot.z-knee.z)*fx);
        demand=Math.max(hipTorque,kneeTorque);
        const ratio=Math.min(1,m.torqueBudget/Math.max(1,demand));
        saturated+=Number(ratio<.999); samples++;
        peakTorque=Math.max(peakTorque,demand); fx*=ratio; fz*=ratio;
        foot.z=-fz/m.groundK;
        peakForce=Math.max(peakForce,Math.hypot(fx,fz));
        work+=Math.max(0,fx*s.vx+fz*s.vz)*dt;
        reachViolations+=Number(!knee.reachable);
      } else {
        const u=clamp((phase-duty)/(1-duty),0,1),smooth=u*u*(3-2*u);
        const target=s.x-m.com+s.vx*period*duty*.5;
        foot.x=(foot.from??foot.x)+(target-(foot.from??foot.x))*smooth;
        foot.z=4*u*(1-u)*.14;
      }
      force.x+=fx; force.z+=fz;
      frameForces.push({x:fx,z:fz,demand});
    }
    s=integrate(s,force,m.mass,dt);
    elapsed=(step+1)*dt;lastForces=frameForces;
    if((step+1)%10===0) trace.push(snapshot(elapsed));
    if(!Number.isFinite(s.z)||s.z<m.length*.38||Math.abs(s.x)>100) {falls=true;break;}
  }
  if(trace.at(-1).t!==elapsed)trace.push(snapshot(elapsed));
  const metrics={distance:s.x,elapsed,meanSpeed:s.x/elapsed,peakForceBW:peakForce/(m.mass*9.81),
    peakTorque,torqueMargin:m.torqueBudget/Math.max(1,peakTorque),forceMargin:m.forceBudget/Math.max(1,peakForce),
    saturationFraction:saturated/Math.max(1,samples),positiveWork:work,falls,reachViolations,
    status:falls?'Support lost':saturated/samples>.05?'Motor budget exceeded':'Completed benchmark'};
  return {schema:'gait-margin-run/v1',model:m,metrics,trace};
}
