/* APEX V51 ZANDVOORT CORE BEGIN */
((root)=>{
  "use strict";

  const VERSION=51;
  const TRACK_ID=`zandvoort`;
  const MODEL_ID=`zandvoort-circuit-model`;
  const COMPRESSED_ID=`zandvoort-circuit-model-gzip`;
  const EXPECTED_GLB_BYTES=143317556;
  const ASSET_READY_EVENT=`apex:v49-assets-ready`;
  const ASSET_WAIT_TIMEOUT_MS=30000;
  const state={prepared:false,preparing:null,bytes:null,compressedBytes:0,decodedBytes:0,released:false,compressedReleasedBeforeBuild:false,waitingForAssets:false,waitedForAssetLoader:false,assetWaitMs:0,hiddenMicroDetails:0,lastError:``};

  function status(message){
    const element=typeof document!==`undefined`?document.getElementById(`loading-status`):null;
    if(element)element.textContent=message
  }

  function validateGlb(bytes){
    if(!(bytes instanceof Uint8Array)||bytes.byteLength!==EXPECTED_GLB_BYTES)throw Error(`Le modèle Zandvoort est incomplet (${bytes?.byteLength||0}/${EXPECTED_GLB_BYTES} octets).`);
    const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(header.getUint32(0,true)!==1179937895||header.getUint32(4,true)!==2||header.getUint32(8,true)!==bytes.byteLength)throw Error(`Le modèle Zandvoort intégré n'est pas un GLB 2.0 valide.`);
    return bytes
  }

  function compressedPackage(){
    const bytes=root.__APEX_ASSETS__?.get?.(COMPRESSED_ID);
    return bytes instanceof Uint8Array?bytes:null
  }

  async function waitForCompressedPackage(){
    const ready=compressedPackage();
    if(ready)return ready;
    if(typeof root.addEventListener!==`function`)throw Error(`Le chargeur local de Zandvoort n'est pas disponible.`);

    const started=typeof performance!==`undefined`?performance.now():Date.now();
    state.waitingForAssets=true;
    state.waitedForAssetLoader=true;
    try{
      return await new Promise((resolve,reject)=>{
        let settled=false,pollHandle=0,timeoutHandle=0;
        const cleanup=()=>{
          root.removeEventListener?.(ASSET_READY_EVENT,check);
          if(pollHandle)root.clearInterval?.(pollHandle);
          if(timeoutHandle)root.clearTimeout?.(timeoutHandle)
        };
        const finish=(callback,value)=>{
          if(settled)return;
          settled=true,cleanup(),callback(value)
        };
        const check=()=>{
          const bytes=compressedPackage();
          if(bytes)return finish(resolve,bytes);
          const loaderError=root.__APEX_DESKTOP_ASSET_REPORT__?.error;
          if(loaderError)finish(reject,Error(`Zandvoort : ${loaderError}`))
        };
        root.addEventListener(ASSET_READY_EVENT,check);
        pollHandle=root.setInterval?.(check,25)||0;
        timeoutHandle=root.setTimeout?.(()=>finish(reject,Error(`Le fichier local de Zandvoort n'a pas été chargé à temps.`)),ASSET_WAIT_TIMEOUT_MS)||0;
        check()
      })
    }finally{
      const ended=typeof performance!==`undefined`?performance.now():Date.now();
      state.assetWaitMs=Math.max(0,Math.round(ended-started));
      state.waitingForAssets=false
    }
  }

  async function prepare(){
    if(state.prepared&&state.bytes)return state.bytes;
    if(state.preparing)return state.preparing;
    state.preparing=(async()=>{
      try{
        status(`ZANDVOORT — LECTURE LOCALE DU CIRCUIT 3D`);
        const compressed=await waitForCompressedPackage();
        status(`ZANDVOORT — DÉCOMPRESSION DU CIRCUIT 3D`);
        if(typeof DecompressionStream!==`function`)throw Error(`Le moteur de décompression gzip n'est pas disponible.`);
        state.compressedBytes=compressed.byteLength;
        const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream(`gzip`));
        state.bytes=validateGlb(new Uint8Array(await new Response(stream).arrayBuffer()));
        root.__APEX_ASSETS__?.delete?.(COMPRESSED_ID);
        state.compressedReleasedBeforeBuild=true;
        state.decodedBytes=state.bytes.byteLength;
        state.prepared=true;
        state.released=false;
        status(`ZANDVOORT — CONSTRUCTION DE LA PISTE, DES DUNES ET DES STANDS`);
        return state.bytes
      }catch(error){
        state.lastError=String(error?.message||error);
        throw error
      }finally{state.preparing=null}
    })();
    return state.preparing
  }

  function release(){
    const bytes=state.bytes?.byteLength||0;
    state.bytes=null;
    root.__APEX_ASSETS__?.delete?.(COMPRESSED_ID);
    state.released=true;
    return bytes
  }

  const readBase=apexReadEmbeddedBytes;
  apexReadEmbeddedBytes=function(id,label){
    if(id===MODEL_ID){
      if(state.bytes)return state.bytes;
      throw Error(`${label||`Le circuit Zandvoort`} n'est pas encore préparé.`)
    }
    return readBase(id,label)
  };

  function configureQuality(world,mode=`auto`){
    if(world?.circuit?.id!==TRACK_ID)return false;
    const fluid=mode===`fluid`,ultra=mode===`ultra`;
    const exact=world.circuit?.group?.children?.find?.(object=>object.userData?.apexPrimitiveCount)||world.scene?.children?.find?.(object=>object.userData?.apexPrimitiveCount);
    let hidden=0;
    exact?.traverse?.(object=>{
      if(!object?.isMesh)return;
      const label=`${object.name||``} ${object.userData?.apexNodeName||``} ${object.material?.name||``}`.toUpperCase();
      const micro=/GRAVEL_STONE|CROWD_(?:ARMS|CAPS|SECONDARY)|DRAINAGE_GRATE_BARS|GUARDRAIL_REFLECTOR|TV_CAMERA_(?:LENS|CABLE)|HVAC_CABLE/.test(label);
      object.visible=!(fluid&&micro);
      if(fluid&&micro)hidden+=1;
      object.receiveShadow=true;
      object.castShadow=ultra&&/BUILDING|GARAGE|GRANDSTAND|GANTRY|BRIDGE|ARMCO|BARRIER|TREE/.test(label)&&!/GLASS|SCREEN|CROWD/.test(label)
    });
    state.hiddenMicroDetails=hidden;
    world._v51ZandvoortQuality=mode;
    return true
  }

  const WorldBase=uu;
  uu=class extends WorldBase{
    constructor(...args){
      super(...args);
      if(this.circuit?.id===TRACK_ID)configureQuality(this,this.qualityMode||`auto`)
    }
    setQuality(mode=`auto`){
      super.setQuality(mode);
      configureQuality(this,mode)
    }
  };

  function report(game=root.__APEX_FORMULA__){
    return{
      loaded:true,version:VERSION,build:`zandvoort-v51`,offline:true,
      tracks:[`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`],
      selected:APEX_V15_SELECTED_TRACK,
      zandvoort:{available:true,selected:game?.world?.circuit?.id===TRACK_ID,length:4259,turns:14,bankingDegrees:18,pitLaneMeters:757.721,pitBoxes:34,prepared:state.prepared,released:state.released,compressedReleasedBeforeBuild:state.compressedReleasedBeforeBuild,waitingForAssets:state.waitingForAssets,waitedForAssetLoader:state.waitedForAssetLoader,assetWaitMs:state.assetWaitMs,compressedBytes:state.compressedBytes,glbBytes:state.decodedBytes||EXPECTED_GLB_BYTES,adaptiveDetail:true,hiddenMicroDetails:state.hiddenMicroDetails,error:state.lastError||null},
      compatibility:{ai:true,weekend:true,qualifying:true,pitStops:true,tyreStrategies:true,damage:true,garage:true,liveries:true,weather:true,singleRenderer:true,networkRequests:false}
    }
  }

  const GameBase=_u;
  _u=class extends GameBase{
    async boot(){
      if(APEX_V15_SELECTED_TRACK===TRACK_ID)await prepare();
      await super.boot();
      if(this.world?.circuit?.id===TRACK_ID){
        configureQuality(this.world,this.world.qualityMode||`auto`);
        release()
      }
      const label=document.querySelector?.(`.runtime-build-label`);
      if(label)label.textContent=`APEX V51 • ${APEX_V15_SELECTED_CONFIG?.short||``} • 5 CIRCUITS • HORS LIGNE`;
      root.__APEX_ZANDVOORT_REPORT_V51__=report(this)
    }
    async startNewRace(){
      await super.startNewRace();
      configureQuality(this.world,this.world?.qualityMode||`auto`);
      root.__APEX_ZANDVOORT_REPORT_V51__=report(this)
    }
  };

  root.__APEX_ZANDVOORT_V51__=Object.freeze({loaded:true,version:VERSION,offline:true,prepare,configureQuality,report})
})(window);
/* APEX V51 ZANDVOORT CORE END */
