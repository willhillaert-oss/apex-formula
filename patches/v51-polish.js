/* APEX FORMULA V51 — five-circuit polish and resilient loading. */
((root)=>{
  "use strict";
  const TRACKS=Object.freeze([`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`]);
  const NAMES=Object.freeze({spa:`SPA-FRANCORCHAMPS`,monaco:`MONACO`,monza:`MONZA`,silverstone:`SILVERSTONE`,zandvoort:`ZANDVOORT`});
  function refresh(){
    const track=String(root.APEX_V15_SELECTED_TRACK||`spa`);
    document.documentElement.dataset.apexVersion=`51`;
    document.documentElement.dataset.apexTrack=track;
    const label=document.querySelector?.(`.runtime-build-label`);
    if(label)label.textContent=`APEX V51 • ${NAMES[track]||track.toUpperCase()} • 5 CIRCUITS`;
    for(const node of document.querySelectorAll?.(`[data-v46-nav="grand-prix"] span`)||[])node.textContent=`5 CIRCUITS`
  }
  const report=()=>({loaded:true,version:51,edition:`V51 ZANDVOORT`,tracks:[...TRACKS],improvements:{fifthCircuit:true,zandvoortExactGlb:true,aiCenterline:true,drivablePitLane:true,fullWeekend:true,qualifying:true,adaptiveGraphics:true,onDemandAssets:true,gzipModel:true,integrityChecks:true,memoryRelease:true},offline:true});
  if(document.readyState===`loading`)document.addEventListener(`DOMContentLoaded`,refresh,{once:true});else refresh();
  root.__APEX_V51__=Object.freeze({loaded:true,version:51,tracks:[...TRACKS],refresh,report});
  root.__APEX_V51_REPORT__=report()
})(window);
