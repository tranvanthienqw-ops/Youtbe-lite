import React, {useCallback, useEffect, useRef, useState} from 'react';
import { getActiveVideoIndex, shouldLoadMoreVideos } from './watchFeedUtils.js';
import {Heart, ExternalLink, Volume2, VolumeX, ChevronUp, ChevronDown, Moon, Timer, Headphones, ListMusic, Repeat, X, Radio} from 'lucide-react';

export default function SwipeFeed({videos=[], favorites=[], onFavorite, onOpen, onWatch, onNeedMore, loadingMore=false, hasMore=false, onExit, onSleepScreen, onSleepTimer, onBackground, autoplayNext=true, onToggleAutoplay, onPlaylist}) {
  const feedRef=useRef(null);
  const playerRef=useRef(null);
  const iframeRef=useRef(null);
  const [active,setActive]=useState(0);
  const [muted,setMuted]=useState(true);
  const [audioNeedsTap,setAudioNeedsTap]=useState(false);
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

  // Use the official IFrame API to mute/unmute the existing player instead of
  // changing its URL (which reloads the iframe and can interrupt playback).
  useEffect(()=>{
    const frame=iframeRef.current;
    if(!frame)return;
    let cancelled=false;
    const setup=()=>{
      if(cancelled||!window.YT?.Player||!iframeRef.current)return;
      try{
        playerRef.current=new window.YT.Player(iframeRef.current,{
          events:{
            onReady:event=>{
              if(cancelled)return;
              try{if(mutedRef.current)event.target.mute();else{event.target.unMute();event.target.playVideo();}}catch{}
            },
            onStateChange:event=>{
              if(cancelled)return;
              // A player that remains cued/paused after an audible autoplay reques
              // needs a direct user gesture on browsers that block audible autoplay.
              if(!mutedRef.current&&(event.data===-1||event.data===5||event.data===2))setAudioNeedsTap(true);
              if(event.data===1)setAudioNeedsTap(false);
            }
          }
        });
      }catch{setAudioNeedsTap(!muted);}
    };
    if(window.YT?.Player)setup();
    else{
      let script=document.querySelector('script[data-watch-yt-api]');
      if(!script){script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.dataset.watchYtApi='1';document.head.appendChild(script);}
      const previous=window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady=()=>{previous?.();setup();};
    }
    return()=>{cancelled=true;try{playerRef.current?.destroy();}catch{}playerRef.current=null;};
  },[videos[active]?.videoId]);

  const toggleSound=()=>{
    if(muted){
      setMuted(false);
      setAudioNeedsTap(true);
      try{playerRef.current?.unMute();playerRef.current?.playVideo();}catch{}
    }else{
      setMuted(true);setAudioNeedsTap(false);
      try{playerRef.current?.mute();}catch{}
    }
  };
  const startWithSound=()=>{
    try{playerRef.current?.unMute();playerRef.current?.playVideo();}catch{}
    setMuted(false);setAudioNeedsTap(false);
  };
  const jump=direction=>{
    const next=Math.max(0,Math.min(videos.length-1,active+direction));
    feedRef.current?.children[next]?.scrollIntoView({behavior:'smooth',block:'start'});
  };
  return <section className="swipe-feed" ref={feedRef} onScroll={onScroll} aria-label="Vertical video feed">
    {videos.map((video,index)=>{
      const isActive=index===active;
      const liked=favorites.some(item=>item.videoId===video.videoId);
      const thumb=video.videoThumbnails?.[0]?.url||`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`;
      const src=`https://www.youtube-nocookie.com/embed/${video.videoId}?autoplay=${isActive?1:0}&mute=1&controls=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;
      return <article className="swipe-slide" key={video.videoId||index}>
        <div className="swipe-backdrop" style={{backgroundImage:`linear-gradient(180deg,#0004,#0008),url("${thumb}")`}}/>
        <div className="swipe-top"><span className="swipe-live-dot"/> FOR YOU <span className="swipe-counter">{index+1} / {videos.length}{loadingMore?' · Loading':''}</span><button className="swipe-exit" onClick={onExit}>Home</button></div>
        <div className="swipe-player-wrap">
          {isActive?<iframe ref={iframeRef} src={src} title={video.title||'YouTube video'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<img src={thumb} alt="" loading="lazy"/>}
          {isActive&&audioNeedsTap&&!muted&&<button className="swipe-audio-unlock" onClick={startWithSound}>Tap to play with sound</button>}
        </div>
        <div className="swipe-gradient"/>
        <div className="swipe-details"><div className="swipe-channel">{video.author||'YouTube creator'}</div><h2>{video.title}</h2><p>{video.viewCount?`${Number(video.viewCount).toLocaleString()} views · `:''}{video.lengthSeconds?`${Math.floor(video.lengthSeconds/60)} min`:'Video'}</p><button className="swipe-open" onClick={()=>onOpen?.(video)}>Open full player <ExternalLink size={14}/></button></div>
        <div className="swipe-actions">
          <button className={liked?'liked':''} onClick={()=>onFavorite?.(video)} aria-label={liked?'Remove favorite':'Add favorite'}><Heart fill={liked?'currentColor':'none'}/><small>{liked?'Saved':'Like'}</small></button>
          <button onClick={toggleSound} aria-label={muted?'Unmute':'Mute'}>{muted?<VolumeX/>:<Volume2/>}<small>{muted?'Muted':'Sound'}</small></button>
          <button onClick={()=>onBackground?.(video)} aria-label="Switch to background mode"><Radio/><small>Background</small></button><button onClick={()=>setToolsOpen(v=>!v)} aria-label="More playback options"><Headphones/><small>Tools</small></button>
          <button onClick={()=>jump(-1)} disabled={index===0} aria-label="Previous video"><ChevronUp/><small>Prev</small></button>
          <button onClick={()=>jump(1)} disabled={index===videos.length-1&&!hasMore} aria-label="Next video"><ChevronDown/><small>Next</small></button>
        </div>
        {toolsOpen&&isActive&&<div className="swipe-tools-panel">
          <div className="swipe-tools-head"><b>Playback options</b><button onClick={()=>setToolsOpen(false)} aria-label="Close options"><X size={17}/></button></div>
          <button onClick={()=>onSleepScreen?.()}><Moon/> Sleep screen</button>
          <button onClick={()=>onSleepTimer?.()}><Timer/> Sleep timer · 30 min</button>

          <button onClick={()=>onToggleAutoplay?.()}><Repeat/> Autoplay next: {autoplayNext?'On':'Off'}</button>
          <button onClick={()=>onPlaylist?.(video)}><ListMusic/> Add to playlist</button>
        </div>}
      </article>;
    })}
    {loadingMore&&<div className="swipe-loading-more">Finding more videos…</div>}
    {!hasMore&&!loadingMore&&videos.length>0&&<div className="swipe-loading-more">No more related videos available</div>}
  </section>;
}
