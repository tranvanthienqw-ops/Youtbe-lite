import React, {useCallback, useRef, useState} from 'react';
import {Heart, ExternalLink, Volume2, VolumeX, ChevronUp, ChevronDown} from 'lucide-react';

export default function SwipeFeed({videos=[], favorites=[], onFavorite, onOpen, onWatch, onExit}) {
  const feedRef=useRef(null);
  const [active,setActive]=useState(0);
  const [muted,setMuted]=useState(true);
  const lastWatched=useRef(null);
  const onScroll=useCallback(()=>{
    const node=feedRef.current;
    if(!node)return;
    const next=Math.max(0,Math.min(videos.length-1,Math.round(node.scrollTop/Math.max(1,node.clientHeight))));
    setActive(next);
    const currentVideo=videos[next];
    if(currentVideo && lastWatched.current!==currentVideo.videoId){lastWatched.current=currentVideo.videoId;onWatch?.(currentVideo);}
  },[videos,onWatch]);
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
        <div className="swipe-top"><span className="swipe-live-dot"/> FOR YOU <span className="swipe-counter">{index+1} / {videos.length}</span><button className="swipe-exit" onClick={onExit}>List view</button></div>
        <div className="swipe-player-wrap">
          {isActive?<iframe src={src} title={video.title||'YouTube video'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<img src={thumb} alt="" loading="lazy"/>}
        </div>
        <div className="swipe-gradient"/>
        <div className="swipe-details"><div className="swipe-channel">{video.author||'YouTube creator'}</div><h2>{video.title}</h2><p>{video.viewCount?`${Number(video.viewCount).toLocaleString()} views · `:''}{video.lengthSeconds?`${Math.floor(video.lengthSeconds/60)} min`: 'Video'} </p><button className="swipe-open" onClick={()=>onOpen?.(video)}>Open full player <ExternalLink size={14}/></button></div>
        <div className="swipe-actions">
          <button className={liked?'liked':''} onClick={()=>onFavorite?.(video)} aria-label={liked?'Remove favorite':'Add favorite'}><Heart fill={liked?'currentColor':'none'}/><small>{liked?'Saved':'Like'}</small></button>
          <button onClick={()=>setMuted(v=>!v)} aria-label={muted?'Unmute':'Mute'}>{muted?<VolumeX/>:<Volume2/>}<small>{muted?'Muted':'Sound'}</small></button>
          <button onClick={()=>jump(-1)} disabled={index===0} aria-label="Previous video"><ChevronUp/><small>Prev</small></button>
          <button onClick={()=>jump(1)} disabled={index===videos.length-1} aria-label="Next video"><ChevronDown/><small>Next</small></button>
        </div>
      </article>;
    })}
  </section>;
}
