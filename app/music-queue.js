/** Native, full-file audio queue. A source is played through its real `ended` event. */
export function createMusicQueue({ audio, tracks = [], onChange, onNotice } = {}) {
  const ownsAudio = !audio;
  audio ||= document.createElement('audio');
  audio.loop = false;
  audio.removeAttribute?.('loop');
  audio.preload = 'metadata';
  let list = [], index = -1, status = 'idle', wantsPlay = false, disposed = false;
  let revision = 0, canEnd = false, handledEnd = -1, suppress = 0;
  let failures = new Set(), volume = Number.isFinite(audio.volume) ? audio.volume : 1;
  const available = track => !!(track && typeof track.src === 'string' && track.src.trim());
  const find = (from, step) => { for(let i=from;i>=0&&i<list.length;i+=step) if(available(list[i])&&!failures.has(i))return i;return -1; };
  const duration = () => Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:(Number.isFinite(list[index]?.duration)?list[index].duration:0);
  function getState(){return{index,track:list[index]||null,playing:status==='playing'&&!audio.paused,status,elapsed:Number.isFinite(audio.currentTime)?audio.currentTime:0,duration:duration(),volume,availableCount:list.filter(available).length,total:list.length,hasNext:find(index+1,1)>=0,hasPrevious:find(index-1,-1)>=0};}
  function emit(){if(!disposed)onChange?.(getState());}
  function notice(message){if(!disposed)onNotice?.(message);}
  function pauseMedia(){suppress++;try{audio.pause();}finally{suppress--;}}
  function stopError(){revision++;wantsPlay=false;canEnd=false;pauseMedia();status='error';emit();notice(list.some(available)?'Չհաջողվեց նվագարկել երգերը։ Կցիր այլ MP3 ֆայլ։':'Ամբողջական MP3 ֆայլերը դեռ կցված չեն։');}
  function sourceMatches(){
    if(index<0||!available(list[index]))return false;
    const actual=audio.currentSrc||audio.src;if(!actual)return true;
    try{return new URL(actual,globalThis.location?.href||'https://local.invalid/').href===new URL(list[index].src,globalThis.location?.href||'https://local.invalid/').href;}catch{return actual===list[index].src;}
  }
  async function start(token=revision){
    if(disposed||token!==revision||index<0)return false;
    wantsPlay=true;status='loading';emit();
    try{
      await audio.play();
      if(disposed||token!==revision)return false;
      if(!wantsPlay){pauseMedia();status='paused';emit();return false;}
      canEnd=true;status='playing';emit();return true;
    }catch(error){
      if(disposed||token!==revision)return false;
      if(!wantsPlay||error?.name==='AbortError'){status=wantsPlay?'loading':'paused';emit();return false;}
      if(error?.name==='NotAllowedError'){wantsPlay=false;status='blocked';emit();notice('Tap Play to resume the music.');return false;}
      return failed(token);
    }
  }
  function loadAt(next,shouldPlay){
    if(disposed)return Promise.resolve(false);
    revision++;const token=revision;canEnd=false;handledEnd=-1;wantsPlay=!!shouldPlay;
    suppress++;
    try{audio.pause();index=next;audio.loop=false;audio.src=list[next].src;audio.load?.();audio.volume=volume;try{audio.currentTime=0;}catch{}}
    finally{suppress--;}
    status=shouldPlay?'loading':'paused';emit();
    return shouldPlay?start(token):Promise.resolve(true);
  }
  function failed(token=revision){
    if(disposed||token!==revision)return Promise.resolve(false);
    failures.add(index);const next=find(index+1,1);
    if(next<0||failures.size>=list.length){stopError();return Promise.resolve(false);}
    notice(`Skipping an unavailable song: ${list[index]?.title||'Audio file'}.`);
    return loadAt(next,wantsPlay);
  }
  function play(){
    if(disposed)return Promise.resolve(false);
    if(index<0||!available(list[index])||status==='ended'||status==='error'){
      failures.clear();const first=find(0,1);if(first<0){stopError();return Promise.resolve(false);}return loadAt(first,true);
    }
    return start();
  }
  function pause(){wantsPlay=false;revision++;canEnd=false;pauseMedia();if(index>=0){status='paused';emit();}}
  function toggle(){return wantsPlay||status==='playing'?pause():play();}
  function select(next){next=Number(next);if(!Number.isInteger(next)||next<0||next>=list.length||!available(list[next])){notice('This song needs an audio file first.');return Promise.resolve(false);}failures.clear();return loadAt(next,wantsPlay||status==='playing');}
  function next(){const n=find(index+1,1);if(n<0)return Promise.resolve(false);return loadAt(n,wantsPlay||status==='playing');}
  function previous(){const n=find(index-1,-1);if(n<0)return Promise.resolve(false);return loadAt(n,wantsPlay||status==='playing');}
  function seek(seconds){if(index<0)return;const end=duration();try{audio.currentTime=Math.max(0,Math.min(end||Infinity,Number(seconds)||0));}catch{}emit();}
  function setVolume(value){volume=Math.max(0,Math.min(1,Number(value)||0));audio.volume=volume;emit();}
  function setTracks(value){
    revision++;wantsPlay=false;canEnd=false;pauseMedia();list=Array.isArray(value)?value.map(track=>({...track})):[];index=-1;failures.clear();status='idle';
    suppress++;try{audio.removeAttribute?.('src');audio.load?.();}finally{suppress--;}
    if(!list.some(available)){status='error';emit();notice('Ամբողջական MP3 ֆայլերը դեռ կցված չեն։');}else emit();
  }
  function ended(){
    if(disposed||index<0||!canEnd||handledEnd===revision||audio.ended===false||!sourceMatches())return;
    handledEnd=revision;canEnd=false;const nextIndex=find(index+1,1);
    if(nextIndex>=0){loadAt(nextIndex,true);return;}
    wantsPlay=false;status='ended';emit();
  }
  const listeners={
    ended,
    error(){if(!suppress&&index>=0&&sourceMatches())failed();},
    loadedmetadata(){if(!suppress)emit();},durationchange(){if(!suppress)emit();},timeupdate(){if(!suppress)emit();},
    play(){if(!suppress&&wantsPlay&&sourceMatches()){status='playing';canEnd=true;emit();}},
    playing(){if(!suppress&&wantsPlay&&sourceMatches()){status='playing';canEnd=true;emit();}},
    pause(){if(!suppress&&!wantsPlay&&!audio.ended&&index>=0&&status!=='ended'&&status!=='error'){status='paused';emit();}},
    volumechange(){if(!suppress){volume=audio.volume;emit();}},
  };
  Object.entries(listeners).forEach(([event,handler])=>audio.addEventListener(event,handler));
  setTracks(tracks);
  return{play,pause,toggle,next,previous,select,seek,setVolume,setTracks,getState,dispose(){if(disposed)return;disposed=true;revision++;wantsPlay=false;pauseMedia();Object.entries(listeners).forEach(([event,handler])=>audio.removeEventListener(event,handler));if(ownsAudio){audio.removeAttribute?.('src');audio.load?.();audio.remove?.();}}};
}
