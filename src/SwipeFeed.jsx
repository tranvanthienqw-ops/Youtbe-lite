import React, {useCallback, useEffect, useRef, useState} from 'react';
import { getActiveVideoIndex, shouldLoadMoreVideos } from './watchFeedUtils.js';
import {Heart, ExternalLink, Volume2, VolumeX, ChevronUp, ChevronDown, Moon, Timer, Headphones, ListMusic, Repeat, X} from 'lucide-react';

export default function SwipeFeed({videos=[], favorites=[], onFavorite, onOpen, onWatch, onNeedMore, loadingMore=false, hasMore=false, onExit, onSleepScreen, onSleepTimer, onBackground, autoplayNext=true, onToggleAutoplay, onPlaylist}) {
  const feedRef=useRef(null);
  const [active,setActive]=useState(0);
  const [muted,setMuted]=useState(true);
  const [toolsOpen,setToolsOpen]=useState(false);
  const lastWatched=useRef(null);
  const onScroll=useCallback(()=>{
    const node=feedRef.current;
    if(!node)return;
    const next=getActiveVideoIndex(node.scrollTop,node.clientHeight,videos.length);
    setActive(next);
    const currentVideo=videos[next];
    if(currentVideo && lastWatched.current!==currentVideo.videoId){lastWatched.current=currentVideo.videoId;onWatch?.(currentVideo);}
    if(shouldLoadMoreVideos(next,videos.length,hasMore))onNeedMore?.();
  },[videos,onWatch,onNeedMore,hasMore]);
  useEffect(()=>{if(videos.length<=3&&hasMore)onNeedMore?.();},[videos.length,hasMore,onNeedMore]);
  useEffect(()=>{if(videos[0]?.videoId)lastWatched.current=null;},[videos[0]?.videoId]);
  const jump=direction=>{
    const next=Math.max(0,Math.min(videos.length-1,active+direction));
    feedRef.current?.children[next]?.scrollIntoView({behavior:'smooth',block:'start'});
  };
  return <section className="swipe-feed" ref={feedRef} onScroll={onScroll} aria-label="Vertical video feed">
    {videos.map((video,index)=>{
      const isActive=index===active;
      const liked=favorites.some(item=>item.videoId===video.videoId);
      const thumb=video.videoThumbnails?.[0]?.url||`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`;
      const src=`https://www.youtube-nocookie.com/embed/${video.videoId}?autoplay=${isActive?1:0}&mute=${muted?1:0}&controls=1&playsinline=1&rel=0&modestbranding=1`;
      return <article className="swipe-slide" key={video.videoId||index}>
        <div className="swipe-backdrop" style={{backgroundImage:`linear-gradient(180deg,#0004,#0008),url("${thumb}")`}}/>
        <div className="swipe-top"><span className="swipe-live-dot"/> FOR YOU <span className="swipe-counter">{index+1} / {videos.length}{loadingMore?' Â· Loading':''}</span><button className="swipe-exit" onClick={onExit}>Home</button></div>
        <div className="swipe-player-wrap">
          {isActive?<iframe src={src} title={video.title||'YouTube video'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<img src={thumb} alt="" loading="lazy"/>}
        </div>
        <div className="swipe-gradient"/>
        <div className="swipe-details"><div className="swipe-channel">{video.author||'YouTube creator'}</div><h2>{video.title}</h2><p>{video.viewCount?`${Number(video.viewCount).toLocaleString()} views Â· `:''}{video.lengthSeconds?`${Math.floor(video.lengthSeconds/60)} min`:'Video'}</p><button className="swipe-open" onClick={()=>onOpen?.(video)}>Open full player <ExternalLink size={14}/></button></div>
        <div className="swipe-actions">
          <button className={liked?'liked':''} onClick={()=>onFavorite?.(video)} aria-label={liked?'Remove favorite':'Add favorite'}><Heart fill={liked?'currentColor':'none'}/><small>{liked?'Saved':'Like'}</small></button>
          <button onClick={()=>setMuted(v=>!v)} aria-label={muted?'Unmute':'Mute'}>{muted?<VolumeX/>:<Volume2/>}<small>{muted?'Muted':'Sound'}</small></button>
          <button onClick={()=>setToolsOpen(v=>!v)} aria-label="More playback options"><Headphones/><small>Tools</small></button>
          <button onClick={()=>jump(-1)} disabled={index===0} aria-label="Previous video"><ChevronUp/><small>Prev</small></button>
          <button onClick={()=>jump(1)} disabled={index===videos.length-1&&!hasMore} aria-label="Next video"><ChevronDown/><small>Next</small></button>
        </div>
        {toolsOpen&&isActive&&<div className="swipe-tools-panel">
          <div className="swipe-tools-head"><b>Playback options</b><button onClick={()=>setToolsOpen(false)} aria-label="Close options"><X size={17}/></button></div>
          <button onClick={()=>onSleepScreen?.()}><Moon/> Sleep screen</button>
          <button onClick={()=>onSleepTimer?.()}><Timer/> Sleep timer Â· 30 min</button>
          <button onClick={()=>onBackground?.(video)}><Headphones/> Background mode</button>
          <button onClick={()=>onToggleAutoplay?.()}><Repeat/> Autoplay next: {autoplayNext?'On':'Off'}</button>
          <button onClick={()=>onPlaylist?.(video)}><ListMusic/> Add to playlist</button>
        </div>}
      </article>;
    })}
    {loadingMore&&<div className="swipe-loading-more">Finding more videosâ€¦</div>}
    {!hasMore&&!loadingMore&&videos.length>0&&<div className="swipe-loading-more">No more related videos available</div>}
  </section>;
}
