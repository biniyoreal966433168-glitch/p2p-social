(function(){
  "use strict";
  const KEY="p2p-social-theme";
  const css=`
    body.night-mode{background:#111827!important;color:#e5e7eb!important;color-scheme:dark}
    body.night-mode :is(header,main,section,article,aside,nav,footer,.card,.container,.modal,.modal-content,.box,.panel,.form-container,.auth-container,.message-list,.chat-container,.order-card,.market-card,.profile-card,.settings-card,.content,.wrapper,.chat-list,.sidebar,.settings-item,.modal-box,.history-box,.order-box,.create-box,.post-card,.feedback-summary,.feedback-item){background-color:#1f2937!important;color:#e5e7eb!important}
    body.night-mode :is(input,select,textarea){background-color:#273449!important;color:#f3f4f6!important;border-color:#4b5563!important;color-scheme:dark}
    body.night-mode :is(.muted,.subtitle,.description,.hint,.text-muted){color:#cbd5e1!important}
    #p2p-global-theme-toggle{position:fixed;right:12px;bottom:78px;top:auto;z-index:2100;border:1px solid #087f73;border-radius:999px;background:#087f73;color:#fff;font:600 13px/1.2 system-ui,sans-serif;padding:10px 13px;box-shadow:0 2px 10px #0002;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
    body.night-mode #p2p-global-theme-toggle{background:#263746;color:#fff;border-color:#4f8e87}
    #p2p-world-transition{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;padding:24px;background:radial-gradient(ellipse at 50% 46%,rgba(6,48,83,.28),rgba(1,5,16,.98) 72%);color:#fff;font-family:system-ui,sans-serif;text-align:center;touch-action:none;overflow:hidden}
    #p2p-world-transition.p2p-world-active{display:flex}
    #p2p-world-transition .world-card{width:min(100%,420px);padding:30px 20px;border:1px solid rgba(160,215,255,.18);border-radius:30px;background:linear-gradient(160deg,rgba(8,22,42,.76),rgba(2,10,24,.82));box-shadow:0 28px 100px rgba(0,0,0,.56),inset 0 1px rgba(255,255,255,.08);backdrop-filter:blur(16px)}
    #p2p-world-transition .world-title{font-size:20px;font-weight:750;margin:0 0 8px}
    #p2p-world-transition .world-hint{font-size:13px;line-height:1.5;color:#c8e5e0;margin:0 0 20px}
    #p2p-world-transition .world-orbit{position:relative;width:clamp(230px,62vw,300px);height:clamp(230px,62vw,300px);margin:0 auto 20px;display:grid;place-items:center;perspective:1000px}
    #p2p-world-transition .world-globe{position:relative;width:clamp(210px,58vw,280px);height:clamp(210px,58vw,280px);border-radius:50%;background:transparent;box-shadow:0 0 0 1px rgba(185,225,255,.38),0 0 52px rgba(54,169,255,.34);transform-style:preserve-3d;transform:rotateY(0deg);will-change:transform}
    #p2p-world-transition .world-globe:before{content:"";position:absolute;inset:0;border-radius:50%;background:#020916 url("https://svs.gsfc.nasa.gov/vis/a000000/a005400/a005477/thumbnail_big.jpg") center/cover no-repeat;box-shadow:inset -28px -12px 42px rgba(0,0,0,.62),inset 10px 6px 24px rgba(255,255,255,.22);backface-visibility:hidden}
    #p2p-world-transition .world-globe:after{content:"✦  ·  ✧     ✦\\A   ·     ✦\\A ✧    ·    ✦";white-space:pre;position:absolute;inset:0;border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;line-height:2.8;color:#fff;font-size:21px;letter-spacing:7px;background:radial-gradient(circle at 35% 30%,#263e69,#071329 65%,#020713);box-shadow:inset -28px -12px 42px rgba(0,0,0,.72),inset 10px 6px 24px rgba(255,255,255,.08);transform:rotateY(180deg);backface-visibility:hidden}
    #p2p-world-transition .world-sun{position:absolute;z-index:2;top:14%;right:19%;font-size:35px;line-height:1;color:#ffd76a;text-shadow:0 0 12px #ffb52e,0 0 28px #ff9e28;backface-visibility:hidden}
    #p2p-world-transition .world-ring{display:none}
    #p2p-world-transition.world-to-night .world-globe{animation:p2pEarthToNight 5s cubic-bezier(.22,.72,.25,1) forwards}
    #p2p-world-transition.world-to-day .world-globe{animation:p2pEarthToDay 5s cubic-bezier(.22,.72,.25,1) forwards}
    #p2p-world-transition.world-to-night .world-sun{opacity:0;transition:opacity 1.8s ease}
    #p2p-world-transition.world-to-day .world-sun{opacity:1;transition:opacity 1.8s ease 2.8s}
    #p2p-world-transition .world-state{font-size:13px;font-weight:650;color:#fff;min-height:20px}
    #p2p-world-transition .world-bar{height:4px;overflow:hidden;background:#ffffff20;border-radius:9px;margin:14px auto 0;max-width:210px}
    #p2p-world-transition .world-bar span{display:block;width:0;height:100%;background:linear-gradient(90deg,#00e5bd,#37a5ff,#d66bff,#ffb347);box-shadow:0 0 15px #3debd2}
    #p2p-world-transition.p2p-world-active .world-bar span{animation:p2pWorldProgress 5s linear forwards}
    #p2p-world-transition.world-complete .world-bar span{width:100%;animation:none}
    @keyframes p2pEarthToNight{from{transform:rotateY(0deg)}to{transform:rotateY(180deg)}}
    @keyframes p2pEarthToDay{from{transform:rotateY(180deg)}to{transform:rotateY(360deg)}}
    @keyframes p2pWorldProgress{to{width:100%}}
    @media(prefers-reduced-motion:reduce){#p2p-world-transition *{animation-duration:.01ms!important;animation-iteration-count:1!important}}\n    @media(max-width:380px){#p2p-world-transition{padding:14px}#p2p-world-transition .world-card{padding:24px 12px}}
  `;
  let holdTimer=null,raf=0,startedAt=0,completed=false,activePointer=null,overlay=null,button=null;
  let stateLabel=null,bar=null;
  function currentMode(){return document.body.classList.contains("night-mode")?"night":"day"}
  function apply(mode){
    const night=mode==="night";
    document.body.classList.toggle("night-mode",night);
    try{localStorage.setItem(KEY,night?"night":"day")}catch{}
    if(button)button.textContent="▌│█║▌║▌║";
    document.documentElement.style.colorScheme=night?"dark":"light";
  }
  function makeOverlay(){
    if(overlay)return overlay;
    overlay=document.createElement("div");overlay.id="p2p-world-transition";
    overlay.innerHTML=`<div class="world-card"><div class="world-title">P2P Social</div><p class="world-hint">Keep holding to change day and night.</p><div class="world-orbit"><div class="world-globe" role="img" aria-label="Three-dimensional Earth rotating from day to night"><span class="world-sun" aria-hidden="true">☀</span></div></div><div class="world-state">Rotating world…</div><div class="world-bar"><span></span></div></div>`;
    document.body.appendChild(overlay);
    stateLabel=overlay.querySelector(".world-state");bar=overlay.querySelector(".world-bar span");
    return overlay;
  }
  function updateProgress(){
    if(!startedAt||completed)return;
    const p=Math.min(1,(performance.now()-startedAt)/5000);
    if(bar)bar.style.width=(p*100)+"%";
    if(raf)cancelAnimationFrame(raf);
    raf=requestAnimationFrame(updateProgress);
  }
  function startHold(e){
    if(e.button!==undefined&&e.button!==0)return;
    if(holdTimer||completed)return;
    e.preventDefault();
    activePointer=e.pointerId??"keyboard";
    try{if(e.pointerId!==undefined&&button?.setPointerCapture)button.setPointerCapture(e.pointerId)}catch{}
    startedAt=performance.now();
    makeOverlay().classList.add("p2p-world-active");
    overlay.classList.remove("world-complete","world-to-night","world-to-day");
    overlay.classList.add(currentMode()==="night"?"world-to-day":"world-to-night");
    if(bar)bar.style.width="0%";
    stateLabel.textContent=currentMode()==="night"?"Night → Day":"Day → Night";
    updateProgress();
    holdTimer=setTimeout(()=>{
      completed=true;holdTimer=null;
      if(raf)cancelAnimationFrame(raf);raf=0;
      const next=currentMode()==="night"?"day":"night";
      apply(next);
      overlay.classList.add("world-complete");
      stateLabel.textContent=next==="night"?"Night mode activated":"Day mode activated";
      overlay.querySelector(".world-title").textContent="World transformed";
    },5000);
  }
  function endHold(e){
    if(!holdTimer&&!completed)return;
    if(activePointer!==null&&e&&e.pointerId!==undefined&&activePointer!==e.pointerId)return;
    activePointer=null;
    if(holdTimer){
      clearTimeout(holdTimer);holdTimer=null;
      if(raf)cancelAnimationFrame(raf);raf=0;
      overlay?.classList.remove("p2p-world-active","world-to-night","world-to-day");
    }else if(completed){
      setTimeout(()=>{
        overlay?.classList.remove("p2p-world-active","world-complete","world-to-night","world-to-day");
        if(overlay){
          overlay.querySelector(".world-title").textContent="P2P Social";
          stateLabel.textContent="Rotating world…";
          if(bar)bar.style.width="0%";
        }
      },650);
    }
    completed=false;startedAt=0;
  }
  function init(){
    if(!document.getElementById("p2p-global-theme-css")){
      const style=document.createElement("style");style.id="p2p-global-theme-css";style.textContent=css;document.head.appendChild(style);
    }
    let saved="day";try{saved=localStorage.getItem(KEY)||"day"}catch{}
    document.body.classList.toggle("night-mode",saved==="night");
    document.documentElement.style.colorScheme=saved==="night"?"dark":"light";
    button=document.getElementById("p2p-global-theme-toggle");
    if(!button){button=document.createElement("button");button.id="p2p-global-theme-toggle";button.type="button";document.body.appendChild(button)}
    button.textContent="▌│█║▌║▌║";
    button.setAttribute("aria-label","Press and hold for five seconds to switch day and night mode");
    button.setAttribute("title","Press and hold for 5 seconds");
    button.addEventListener("pointerdown",startHold);
    button.addEventListener("pointerup",endHold);
    button.addEventListener("pointercancel",endHold);
    button.addEventListener("lostpointercapture",endHold);
    button.addEventListener("contextmenu",e=>e.preventDefault());
    button.addEventListener("keydown",e=>{if((e.key===" "||e.key==="Enter")&&!e.repeat)startHold(e)});
    button.addEventListener("keyup",e=>{if(e.key===" "||e.key==="Enter")endHold(e)});
    window.p2pSetTheme=apply;
    window.p2pToggleTheme=()=>apply(currentMode()==="night"?"day":"night");
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
