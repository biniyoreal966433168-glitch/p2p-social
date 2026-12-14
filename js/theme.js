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
    #p2p-fingerprint-overlay{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;padding:24px;background:radial-gradient(circle at 50% 45%,rgba(13,72,67,.98),rgba(3,13,22,.99) 68%);color:#fff;font-family:system-ui,sans-serif;text-align:center;touch-action:none}
    #p2p-fingerprint-overlay.p2p-fingerprint-active{display:flex}
    #p2p-fingerprint-overlay .fp-card{width:min(100%,360px);padding:28px 20px 25px;border:1px solid rgba(255,255,255,.15);border-radius:26px;background:rgba(8,25,35,.72);box-shadow:0 22px 90px rgba(0,0,0,.4);backdrop-filter:blur(18px)}
    #p2p-fingerprint-overlay .fp-title{font-size:20px;font-weight:750;letter-spacing:.01em;margin:0 0 7px}
    #p2p-fingerprint-overlay .fp-hint{font-size:13px;line-height:1.5;color:#c8e5e0;margin:0 0 20px}
    #p2p-fingerprint-overlay .fp-sensor{position:relative;width:174px;height:174px;margin:0 auto 19px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(from -90deg,#16e0bd var(--fp-progress,0%),rgba(255,255,255,.12) 0);box-shadow:0 0 35px rgba(0,229,190,.15)}
    #p2p-fingerprint-overlay .fp-sensor:before{content:"";position:absolute;inset:5px;border-radius:50%;background:#081b25;box-shadow:inset 0 0 25px rgba(0,0,0,.55)}
    #p2p-fingerprint-overlay .fp-fingerprint{position:relative;width:116px;height:116px;overflow:visible;filter:drop-shadow(0 0 8px rgba(40,255,214,.45))}
    #p2p-fingerprint-overlay .fp-fingerprint path{fill:none;stroke:url(#p2pFpGradient);stroke-width:3.1;stroke-linecap:round;stroke-dasharray:230;stroke-dashoffset:230;animation:fpDraw 5s linear forwards,fpGlow 1.4s ease-in-out infinite alternate}
    #p2p-fingerprint-overlay .fp-fingerprint path:nth-child(2n){animation-delay:.12s}
    #p2p-fingerprint-overlay .fp-fingerprint path:nth-child(3n){animation-delay:.24s}
    #p2p-fingerprint-overlay .fp-count{position:relative;font-size:14px;font-weight:750;letter-spacing:.08em;color:#a8fff0}
    #p2p-fingerprint-overlay .fp-state{font-size:13px;font-weight:650;color:#fff;min-height:20px}
    #p2p-fingerprint-overlay .fp-bar{height:4px;overflow:hidden;background:#ffffff20;border-radius:9px;margin:14px auto 0;max-width:210px}
    #p2p-fingerprint-overlay .fp-bar span{display:block;width:0;height:100%;background:linear-gradient(90deg,#00e5bd,#37a5ff,#d66bff,#ffb347);box-shadow:0 0 15px #3debd2}
    #p2p-fingerprint-overlay.p2p-fingerprint-active .fp-bar span{animation:fpProgress 5s linear forwards}
    #p2p-fingerprint-overlay.fp-complete .fp-bar span{width:100%;animation:none}
    #p2p-fingerprint-overlay.fp-complete .fp-state{color:#7dffce}
    @keyframes fpDraw{to{stroke-dashoffset:0}}
    @keyframes fpGlow{from{opacity:.58}to{opacity:1}}
    @keyframes fpProgress{to{width:100%}}
    @media(prefers-reduced-motion:reduce){#p2p-fingerprint-overlay *{animation-duration:0.01ms!important;animation-iteration-count:1!important}}
  `;
  let holdTimer=null,raf=0,startedAt=0,completed=false,activePointer=null,overlay=null,progressRing=null,countLabel=null,stateLabel=null,button=null;
  function currentMode(){return document.body.classList.contains("night-mode")?"night":"day"}
  function apply(mode){const night=mode==="night";document.body.classList.toggle("night-mode",night);try{localStorage.setItem(KEY,night?"night":"day")}catch{}if(button)button.textContent=night?"Hold 5s · Day Mode":"Hold 5s · Night Mode";document.documentElement.style.colorScheme=night?"dark":"light"}
  function makeOverlay(){
    if(overlay)return overlay;
    overlay=document.createElement("div");overlay.id="p2p-fingerprint-overlay";
    overlay.innerHTML=`<div class="fp-card"><div class="fp-title">P2P Social theme switch</div><p class="fp-hint">Keep your finger pressed on the sensor for 5 seconds.</p><div class="fp-sensor"><svg class="fp-fingerprint" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="p2pFpGradient" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#00e5bd"/><stop offset=".35" stop-color="#39a7ff"/><stop offset=".68" stop-color="#d66bff"/><stop offset="1" stop-color="#ffb347"/></linearGradient></defs><path d="M60 13c-24 0-43 19-43 43"/><path d="M60 22c-19 0-34 15-34 34"/><path d="M60 31c-14 0-25 11-25 25"/><path d="M60 40c-9 0-16 7-16 16"/><path d="M60 13c24 0 43 19 43 43"/><path d="M60 22c19 0 34 15 34 34"/><path d="M60 31c14 0 25 11 25 25"/><path d="M60 40c9 0 16 7 16 16"/><path d="M17 59c0 27 10 42 21 51"/><path d="M26 59c0 22 8 34 17 43"/><path d="M35 59c0 16 6 26 13 34"/><path d="M103 59c0 27-10 42-21 51"/><path d="M94 59c0 22-8 34-17 43"/><path d="M85 59c0 16-6 26-13 34"/><path d="M48 58c0-7 5-12 12-12s12 5 12 12c0 18-3 32-9 43"/><path d="M57 59c0-2 1-3 3-3s3 1 3 3c0 15-2 26-6 36"/></svg></div><div class="fp-count">5.0s</div><div class="fp-state">Fingerprint flow starting…</div><div class="fp-bar"><span></span></div></div>`;
    document.body.appendChild(overlay);
    progressRing=overlay.querySelector(".fp-sensor");countLabel=overlay.querySelector(".fp-count");stateLabel=overlay.querySelector(".fp-state");
    return overlay;
  }
  function updateProgress(){
    if(!startedAt||completed)return;
    const p=Math.min(1,(performance.now()-startedAt)/5000);
    if(progressRing)progressRing.style.setProperty("--fp-progress",(p*100)+"%");
    if(countLabel)countLabel.textContent=Math.max(0,(5-p*5)).toFixed(1)+"s";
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
    makeOverlay().classList.add("p2p-fingerprint-active");
    overlay.classList.remove("fp-complete");
    progressRing?.style.setProperty("--fp-progress","0%");
    overlay.querySelectorAll(".fp-fingerprint path").forEach(path=>{path.style.animation="none";void path.getBoundingClientRect();path.style.animation="";});
    stateLabel.textContent="Keep holding…";
    countLabel.textContent="5.0s";
    updateProgress();
    holdTimer=setTimeout(()=>{
      completed=true;holdTimer=null;
      if(raf)cancelAnimationFrame(raf);raf=0;
      const next=currentMode()==="night"?"day":"night";
      apply(next);
      overlay.classList.add("fp-complete");
      countLabel.textContent="Complete";
      stateLabel.textContent=next==="night"?"Night Mode activated":"Day Mode activated";
      overlay.querySelector(".fp-title").textContent="Theme changed";
    },5000);
  }
  function endHold(e){
    if(!holdTimer&&!completed)return;
    if(activePointer!==null&&e&&e.pointerId!==undefined&&activePointer!==e.pointerId)return;
    activePointer=null;
    if(holdTimer){clearTimeout(holdTimer);holdTimer=null;if(raf)cancelAnimationFrame(raf);raf=0;overlay?.classList.remove("p2p-fingerprint-active");}
    else if(completed){setTimeout(()=>{overlay?.classList.remove("p2p-fingerprint-active","fp-complete");if(overlay){overlay.querySelector(".fp-title").textContent="P2P Social theme switch";stateLabel.textContent="Keep your finger pressed on the sensor for 5 seconds.";countLabel.textContent="5.0s";progressRing?.style.setProperty("--fp-progress","0%");}},650);}
    completed=false;startedAt=0;
  }
  function init(){
    if(!document.getElementById("p2p-global-theme-css")){const style=document.createElement("style");style.id="p2p-global-theme-css";style.textContent=css;document.head.appendChild(style)}
    let saved="day";try{saved=localStorage.getItem(KEY)||"day"}catch{}
    document.body.classList.toggle("night-mode",saved==="night");
    document.documentElement.style.colorScheme=saved==="night"?"dark":"light";
    button=document.getElementById("p2p-global-theme-toggle");
    if(!button){button=document.createElement("button");button.id="p2p-global-theme-toggle";button.type="button";document.body.appendChild(button)}
    button.textContent=currentMode()==="night"?"Hold 5s · Day Mode":"Hold 5s · Night Mode";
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