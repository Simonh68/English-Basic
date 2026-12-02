(() => {
  'use strict';
  const base = new URL('../word-forge/audio/', location.href);
  let context, generation=0, source=null, finishCurrent=null;
  const buffers=new Map();
  const key=(text)=>/^[a-z]$/i.test(text)?'letter-'+text.toLowerCase():text.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  function prime(){
    const C=window.AudioContext||window.webkitAudioContext;
    if(!C)return false;
    try{context ||= new C(); if(context.state!=='running')context.resume().catch(()=>{});return true}catch{return false}
  }
  function load(text){
    const k=key(text);
    if(!buffers.has(k)){
      const p=fetch(new URL(k+'.mp3',base),{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('audio '+r.status);return r.arrayBuffer()}).then(b=>context.decodeAudioData(b)).catch(e=>{buffers.delete(k);throw e});
      buffers.set(k,p);
    }
    return buffers.get(k);
  }
  function cancel(){generation++;if(finishCurrent)finishCurrent({ok:false,reason:'cancelled'});if(source)try{source.stop()}catch{}source=null}
  async function speak(text,options={}){
    if(!prime())return {ok:false,reason:'unsupported'};
    const g=generation;let timer;
    try{
      const buffer=await Promise.race([load(text),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('load timeout')),4500)})]);
      clearTimeout(timer);
      if(g!==generation||document.hidden)return {ok:false,reason:'cancelled'};
      if(context.state!=='running')return {ok:false,reason:'not-allowed'};
      return await new Promise(resolve=>{
        if(finishCurrent)finishCurrent({ok:false,reason:'replaced'});
        if(source)try{source.stop()}catch{}
        const node=context.createBufferSource();source=node;node.buffer=buffer;node.playbackRate.value=Math.max(.5,Math.min(1.5,(options.rate??.8)/.85));node.connect(context.destination);
        let watchdog;
        const finish=(result)=>{clearTimeout(watchdog);node.onended=null;try{node.stop()}catch{}try{node.disconnect()}catch{}if(source===node)source=null;if(finishCurrent===finish)finishCurrent=null;resolve(result)};
        finishCurrent=finish;node.onended=()=>finish({ok:true,reason:'ended'});
        watchdog=setTimeout(()=>finish({ok:false,reason:'timeout'}),Math.ceil(buffer.duration/node.playbackRate.value*1000)+1500);
        try{node.start()}catch{finish({ok:false,reason:'exception'})}
      });
    }catch{clearTimeout(timer);return {ok:false,reason:'load-error'}}
  }
  function preload(words){if(!context)return;for(const t of words)load(t).catch(()=>{});}
  window.WF_RECORDED=Object.freeze({prime,speak,cancel,preload});
  document.addEventListener('click',prime,true);
  document.addEventListener('touchend',prime,{capture:true,passive:true});
  document.addEventListener('keydown',prime,true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancel();context?.suspend().catch(()=>{})}});
  window.addEventListener('pagehide',cancel);
})();