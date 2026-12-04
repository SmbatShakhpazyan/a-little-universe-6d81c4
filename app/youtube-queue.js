let apiPromise;
function loadYouTubeAPI(){
  if(globalThis.YT?.Player)return Promise.resolve(globalThis.YT);
  if(apiPromise)return apiPromise;
  apiPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;script.referrerPolicy='strict-origin-when-cross-origin';
    const previous=globalThis.onYouTubeIframeAPIReady;
    let settled=false;
    const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);if(error){script.remove();apiPromise=undefined;reject(error);}else resolve(globalThis.YT);};
    globalThis.onYouTubeIframeAPIReady=()=>{try{previous?.();}finally{finish();}};
    script.onerror=()=>finish(new Error('YouTube API unavailable'));
    const timer=setTimeout(()=>finish(new Error('YouTube API timeout')),8000);
    document.head.appendChild(script);
  });return apiPromise;
}

/** A single visible official player; one guarded ended event advances one full video. */
export function createYouTubeQueue({host,tracks=[],onChange,onNotice,onReveal,loadAPI=loadYouTubeAPI}={}){
  if(!host)throw new Error('A visible YouTube player host is required.');
  const doc=host.ownerDocument||globalThis.document;
  const list=tracks.filter(track=>typeof track.videoId==='string'&&track.videoId.trim()).map(track=>({...track}));
  const ids=list.map(track=>track.videoId);
  let player=null,ready=false,preparing=null,disposed=false,index=list.length?0:-1,status='idle',actualPlaying=false,intent=false,volume=.7;
  let elapsed=0,duration=0,timer=null,readyTimer,revision=0,observer,ratio=null,readyReject;
  const failed=new Set();
  let switching=false,desiredIndex=null,pendingCue=null,canEnd=false,handledEnd=-1;
  let visibilityReason='unchecked';
  Object.assign(host.style,{minWidth:'200px',minHeight:'200px'});
  function call(method,...args){try{return player?.[method]?.(...args);}catch{return undefined;}}
  function actualIndex(){const videoId=call('getVideoData')?.video_id;const mapped=videoId?ids.indexOf(videoId):-1;return mapped>=0?mapped:index;}
  function sync(){const actual=actualIndex();if(switching&&desiredIndex!==null&&Number.isInteger(actual)&&actual!==desiredIndex)return;if(Number.isInteger(actual)&&actual>=0&&actual<list.length)index=actual;const t=call('getCurrentTime'),d=call('getDuration');if(Number.isFinite(t))elapsed=t;if(Number.isFinite(d)&&d>=0)duration=d;const v=call('getVolume');if(Number.isFinite(v))volume=v/100;}
  function getState(){return{index,track:list[index]||null,playing:actualPlaying,status,elapsed,duration,volume,availableCount:list.length,total:tracks.length,hasNext:index>=0&&index<list.length-1,hasPrevious:index>0};}
  function emit(){if(!disposed)onChange?.(getState());}
  function notice(text){if(!disposed)onNotice?.(text);}
  function stopTimer(){clearInterval(timer);timer=null;}
  function visible(){
    visibilityReason='visible';
    if(doc?.visibilityState==='hidden'){visibilityReason='document-hidden';return false;}
    const b=host.getBoundingClientRect?.();if(!b){visibilityReason='no-bounds';return ratio===null||ratio>=.5;}
    if(b.width<200||b.height<200){visibilityReason='below-minimum-size';return false;}
    const view=doc?.defaultView||globalThis;const w=view.innerWidth||100000,h=view.innerHeight||100000;
    const fraction=Math.max(0,Math.min(b.right,w)-Math.max(b.left,0))*Math.max(0,Math.min(b.bottom,h)-Math.max(b.top,0))/(b.width*b.height);
    if(fraction<.5||ratio!==null&&ratio<.5){visibilityReason='below-half-intersection';return false;}
    const css=view.getComputedStyle?.(host);if(css&&(css.display==='none'||css.visibility==='hidden'||Number(css.opacity)===0)){visibilityReason='css-hidden';return false;}
    if(doc?.elementFromPoint){let clear=0;for(const [x,y]of[[.25,.25],[.75,.25],[.5,.5],[.25,.75],[.75,.75]]){const top=doc.elementFromPoint(b.left+b.width*x,b.top+b.height*y);if(top&&(top===host||host.contains?.(top)))clear++;}if(clear<3){visibilityReason='occluded';return false;}}
    return true;
  }
  function autoPause(){if(actualPlaying&&!visible()){intent=false;actualPlaying=false;stopTimer();call('pauseVideo');status='paused';emit();}}
  function blocked(){switching=false;desiredIndex=null;intent=false;actualPlaying=false;stopTimer();status='blocked';emit();notice('Նվագարկելու համար սեղմիր ▶ կոճակը YouTube նվագարկչում։');}
  function stateChange(event){
    if(disposed)return;const state=event.data,actualIndex=(()=>{const videoId=call('getVideoData')?.video_id,mapped=videoId?ids.indexOf(videoId):-1;return mapped>=0?mapped:index;})();if(switching&&desiredIndex!==null&&Number.isInteger(actualIndex)&&actualIndex!==desiredIndex){emit();return;}sync();
    if(state===1){switching=false;desiredIndex=null;pendingCue=null;canEnd=true;if(!visible()){const b=host.getBoundingClientRect?.();console.warn('YouTube playback paused: player not visible',{reason:visibilityReason,ratio,bounds:b?{x:b.x??b.left,y:b.y??b.top,width:b.width,height:b.height}:null});intent=false;call('pauseVideo');actualPlaying=false;status='paused';stopTimer();emit();return;}actualPlaying=true;intent=true;status='playing';if(!timer)timer=setInterval(()=>{autoPause();if(actualPlaying){sync();emit();}},750);}
    else if(state===0){
      if(!canEnd||handledEnd===revision)return;
      handledEnd=revision;canEnd=false;actualPlaying=false;stopTimer();
      if(index===list.length-1){intent=false;switching=false;desiredIndex=null;status='ended';call('pauseVideo');}
      else if(intent){select(index+1);return;}
      else status='ended';
    }
    else if(state===2){actualPlaying=false;stopTimer();if(!switching)intent=false;if(status!=='blocked'&&status!=='ended'&&status!=='error')status=switching&&intent?'loading':'paused';}
    else if(state===3){actualPlaying=false;stopTimer();status=intent?'loading':'paused';}
    else if(state===5||state===-1){actualPlaying=false;stopTimer();if(status!=='blocked'&&status!=='error')status=intent?'loading':'paused';}
    emit();
  }
  function playerError(event){
    if(disposed)return;console.warn('YouTube player error',event.data);sync();actualPlaying=false;stopTimer();failed.add(index);
    if(![100,101,150].includes(Number(event.data))){intent=false;status='error';emit();notice('YouTube նվագարկիչը չի կարող բացել այս երգը։ Օգտագործիր պաշտոնական հղումը։');return;}
    notice('Այս երգը հնարավոր չէ նվագարկել այստեղ։ Կարող ես բացել պաշտոնական YouTube հղումը։');
    const nextIndex=list.findIndex((_,i)=>i>index&&!failed.has(i));
    if(nextIndex<0||failed.size>=list.length){intent=false;switching=false;desiredIndex=null;status='error';emit();return;}
    const keepPlaying=intent;index=nextIndex;switching=true;desiredIndex=index;pendingCue=keepPlaying?null:index;elapsed=0;duration=0;status=keepPlaying?'loading':'paused';emit();
    canEnd=false;if(keepPlaying&&visible())call('loadVideoById',{videoId:ids[index],startSeconds:0});else{intent=false;pendingCue=index;call('cueVideoById',{videoId:ids[index],startSeconds:0});}
  }
  async function prepare(){
    if(disposed)return false;if(ready)return true;if(preparing)return preparing;
    status='loading';emit();
    preparing=(async()=>{
      try{
        const YT=await loadAPI();if(disposed)return false;
        const mount=doc.createElement('div');host.replaceChildren(mount);
        await new Promise((resolve,reject)=>{
          readyReject=reject;readyTimer=setTimeout(()=>reject(new Error('Player readiness timeout')),8000);
          player=new YT.Player(mount,{width:'100%',height:'100%',videoId:ids[Math.max(0,index)]||undefined,playerVars:{playsinline:1,origin:globalThis.location?.origin||'http://localhost',enablejsapi:1,controls:1,rel:0,autoplay:0},events:{
            onReady(event){if(disposed)return;player=event.target;clearTimeout(readyTimer);readyReject=null;ready=true;call('setLoop',false);call('setShuffle',false);call('setVolume',volume*100);const iframe=call('getIframe');if(iframe){iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.setAttribute?.('referrerpolicy','strict-origin-when-cross-origin');Object.assign(iframe.style||{},{minWidth:'200px',minHeight:'200px'});}status=ids.length?'paused':'error';emit();resolve();},
            onStateChange:stateChange,onAutoplayBlocked:blocked,onError:playerError,
          }});
        });return true;
      }catch(error){clearTimeout(readyTimer);if(!disposed){ready=false;call('destroy');player=null;intent=false;actualPlaying=false;status='error';emit();notice('YouTube-ը չի բեռնվել։ Ստուգիր ինտերնետը և կրկին սեղմիր նվագարկման կոճակը։');}return false;}
      finally{preparing=null;}
    })();return preparing;
  }
  async function play(){
    if(disposed)return false;onReveal?.();ratio=null;const replay=status==='ended';const token=++revision;intent=true;
    if(!await prepare()||disposed||token!==revision)return false;
    if(!ids.length){intent=false;status='error';emit();return false;}
    if(!visible()){blocked();return false;}
    failed.clear();intent=true;switching=true;desiredIndex=replay?0:(pendingCue??index);index=desiredIndex;status='loading';emit();
    if(replay||pendingCue!==null||index<0){index=Math.max(0,desiredIndex);call('loadVideoById',{videoId:ids[index],startSeconds:0});}else call('playVideo');return true;
  }
  function pause(){revision++;switching=pendingCue!==null;desiredIndex=pendingCue;intent=false;actualPlaying=false;stopTimer();call('pauseVideo');if(status!=='error'&&status!=='ended')status='paused';emit();}
  function toggle(){return intent||actualPlaying?pause():play();}
  async function select(nextIndex){
    nextIndex=Number(nextIndex);if(!Number.isInteger(nextIndex)||nextIndex<0||nextIndex>=ids.length)return false;
    const playing=intent||actualPlaying;const token=++revision;if(playing)onReveal?.();if(!await prepare()||disposed||token!==revision)return false;
    failed.clear();index=nextIndex;canEnd=false;switching=true;desiredIndex=index;pendingCue=playing?null:index;elapsed=0;duration=0;intent=playing;actualPlaying=false;stopTimer();status=playing?'loading':'paused';
    if(playing&&visible())call('loadVideoById',{videoId:ids[index],startSeconds:0});else{intent=false;call('cueVideoById',{videoId:ids[index],startSeconds:0});}emit();return true;
  }
  function next(){return index<ids.length-1?select(index+1):Promise.resolve(false);}
  function previous(){return index>0?select(index-1):Promise.resolve(false);}
  function seek(seconds){if(!ready)return;const keepPaused=!actualPlaying;call('seekTo',Math.max(0,Math.min(duration||Infinity,Number(seconds)||0)),true);if(keepPaused)call('pauseVideo');sync();emit();}
  function setVolume(value){volume=Math.max(0,Math.min(1,Number(value)||0));call('setVolume',volume*100);emit();}
  if(globalThis.IntersectionObserver){observer=new IntersectionObserver(entries=>{ratio=entries[0]?.intersectionRatio??0;autoPause();},{threshold:[0,.5,1]});observer.observe(host);}
  doc?.addEventListener?.('visibilitychange',autoPause);
  emit();
  return{play,pause,toggle,next,previous,select,seek,setVolume,getState,prepare,dispose(){if(disposed)return;disposed=true;revision++;intent=false;stopTimer();clearTimeout(readyTimer);readyReject?.(new Error('Disposed'));observer?.disconnect();doc?.removeEventListener?.('visibilitychange',autoPause);call('destroy');player=null;ready=false;}};
}
