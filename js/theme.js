(function(){
"use strict";
const KEY="p2p-social-theme";
const EARTH_TEXTURE_URL="https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/july/world.200407.3x5400x2700.jpg";
const css=`
body.night-mode{background:#111827!important;color:#e5e7eb!important;color-scheme:dark}
body.night-mode :is(header,main,section,article,aside,nav,footer,.card,.container,.modal,.modal-content,.box,.panel,.form-container,.auth-container,.message-list,.chat-container,.order-card,.market-card,.profile-card,.settings-card,.content,.wrapper,.chat-list,.sidebar,.settings-item,.modal-box,.history-box,.order-box,.create-box,.post-card,.feedback-summary,.feedback-item){background-color:#1f2937!important;color:#e5e7eb!important}
body.night-mode :is(input,select,textarea){background-color:#273449!important;color:#f3f4f6!important;border-color:#4b5563!important;color-scheme:dark}
body.night-mode :is(.muted,.subtitle,.description,.hint,.text-muted){color:#cbd5e1!important}
#p2p-global-theme-toggle{position:fixed;right:12px;bottom:78px;z-index:2100;width:42px;height:42px;padding:0;display:grid;place-items:center;border:1px solid rgba(8,127,115,.55);border-radius:50%;background:rgba(5,28,39,.82);color:#fff;box-shadow:0 3px 14px #0003;cursor:pointer;touch-action:manipulation;user-select:none;backdrop-filter:blur(8px)}
#p2p-global-theme-toggle .p2p-theme-earth{display:block;width:32px;height:32px;object-fit:cover;border-radius:50%;animation:p2pEarthSpin 12s linear infinite;filter:drop-shadow(0 0 5px rgba(45,211,232,.5))}
#p2p-global-theme-toggle .p2p-theme-mode{position:absolute;right:-2px;bottom:-2px;width:17px;height:17px;display:grid;place-items:center;border:1px solid #fff9;border-radius:50%;background:#087f73;color:#fff;font:11px/1 system-ui,sans-serif}
@keyframes p2pEarthSpin{to{transform:rotate(360deg)}}
body.night-mode #p2p-global-theme-toggle{background:rgba(19,35,53,.9);border-color:#4f8e87}
body.night-mode #p2p-global-theme-toggle .p2p-theme-mode{background:#334155}
#p2p-world-transition{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;z-index:2147483000;display:none;align-items:center;justify-content:center;padding:0;background:radial-gradient(ellipse at 50% 48%,rgba(8,127,115,.18),transparent 58%),linear-gradient(145deg,#04151f,#082b35 55%,#061923);color:#fff;font-family:system-ui,sans-serif;text-align:center;touch-action:none;overflow:hidden}
#p2p-world-transition.p2p-world-active{display:flex}
#p2p-world-transition .world-card{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100vw;height:100vh;height:100dvh;max-width:none;padding:24px 16px;background:transparent;border:0;border-radius:0}
#p2p-world-transition .world-brand{position:absolute;top:max(18px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;white-space:nowrap}
#p2p-world-transition .world-brand-copy{display:flex;flex-direction:column;gap:4px;text-align:left;text-shadow:0 2px 18px #0009}
#p2p-world-transition .world-brand-copy strong{font-size:clamp(20px,4.8vw,27px);font-weight:800;color:#fff;letter-spacing:-.3px}
#p2p-world-transition .world-brand-copy strong span{color:#8ff5e2}
#p2p-world-transition .world-brand-copy small{font-size:9px;letter-spacing:.7px;color:rgba(240,255,255,.8)}
#p2p-world-transition .world-logo{position:static;width:clamp(58px,15vw,68px);height:clamp(58px,15vw,68px);border-radius:22px;object-fit:contain;filter:drop-shadow(0 5px 18px rgba(31,220,190,.32));animation:p2pLogoArrival .8s cubic-bezier(.16,1,.3,1) both}\n#p2p-world-transition .world-title{display:none}\n@keyframes p2pLogoArrival{from{opacity:0;transform:translate(-50%,-12px) scale(.82);filter:blur(8px)}to{opacity:1;transform:translate(-50%,0) scale(1);filter:drop-shadow(0 5px 18px rgba(31,220,190,.32))}}
#p2p-world-transition .world-hint{display:none}
#p2p-world-transition .world-canvas-wrap{position:relative;width:min(94vw,82dvh);height:min(94vw,82dvh);max-width:900px;max-height:900px;margin:0 auto 18px;border-radius:50%;overflow:visible;filter:drop-shadow(0 18px 60px rgba(35,220,205,.30));animation:p2pEarthFloat 6s ease-in-out infinite}\n#p2p-world-transition .world-canvas-wrap::before,#p2p-world-transition .world-canvas-wrap::after{content:"";position:absolute;inset:-3.5%;border:1px solid rgba(104,235,230,.48);border-radius:50%;pointer-events:none;box-shadow:0 0 18px rgba(54,210,220,.18),inset 0 0 18px rgba(54,210,220,.10)}\n#p2p-world-transition .world-canvas-wrap::before{transform:rotate(-18deg) scaleY(.34);border-color:rgba(119,245,232,.72);animation:p2pEarthOrbit 9s linear infinite}\n#p2p-world-transition .world-canvas-wrap::after{inset:-7%;border-color:rgba(104,190,220,.24);transform:rotate(24deg) scaleY(.72);animation:p2pEarthOrbitReverse 16s linear infinite}\n#p2p-world-transition .world-modal-art{position:absolute;z-index:0;inset:-19%;width:138%;height:138%;object-fit:contain;border-radius:50%;opacity:.34;mix-blend-mode:screen;pointer-events:none;filter:drop-shadow(0 0 22px rgba(45,210,235,.35));animation:p2pModalArtSpin 32s linear infinite}\n#p2p-world-transition canvas{position:relative;z-index:1;display:block;width:100%;height:100%;border-radius:50%;box-shadow:inset -24px -10px 45px rgba(0,10,30,.35),0 0 38px rgba(47,213,226,.22)}\n@keyframes p2pModalArtSpin{to{transform:rotate(360deg)}}\n@keyframes p2pEarthFloat{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-8px) scale(1.012)}}\n@keyframes p2pEarthOrbit{to{transform:rotate(342deg) scaleY(.34)}}\n@keyframes p2pEarthOrbitReverse{to{transform:rotate(-336deg) scaleY(.72)}}
#p2p-world-transition canvas{display:block;width:100%;height:100%}
#p2p-world-transition .world-state{position:absolute;bottom:max(54px,calc(env(safe-area-inset-bottom) + 38px));left:12px;right:12px;font-size:14px;font-weight:650;min-height:20px;color:#fff;text-shadow:0 2px 12px #000}
#p2p-world-transition .world-state.p2p-activated{font-size:clamp(34px,8vw,64px);font-weight:850;letter-spacing:.045em;line-height:1.05;color:#48f0b5;text-shadow:0 0 8px rgba(72,240,181,.9),0 0 24px rgba(34,211,164,.75),0 0 54px rgba(16,185,129,.55),0 3px 18px rgba(0,0,0,.8);animation:p2pActivationReveal .72s cubic-bezier(.16,1,.3,1) both,p2pActivationGlow 1.25s ease-in-out .35s infinite alternate}
@keyframes p2pActivationReveal{0%{opacity:0;transform:translateY(18px) scale(.72);filter:blur(12px)}65%{opacity:1;transform:translateY(-3px) scale(1.08);filter:blur(0)}100%{opacity:1;transform:translateY(0) scale(1)}}
@keyframes p2pActivationGlow{from{ text-shadow:0 0 8px rgba(72,240,181,.8),0 0 22px rgba(34,211,164,.6),0 3px 18px rgba(0,0,0,.8)}to{text-shadow:0 0 14px rgba(72,240,181,1),0 0 38px rgba(34,211,164,.95),0 0 68px rgba(16,185,129,.7),0 3px 18px rgba(0,0,0,.8)}}
#p2p-world-transition .world-bar{position:absolute;bottom:max(28px,calc(env(safe-area-inset-bottom) + 14px));left:50%;transform:translateX(-50%);height:4px;width:min(70vw,320px);overflow:hidden;background:#ffffff30;border-radius:9px;margin:0}
#p2p-world-transition .world-bar span{display:block;width:0;height:100%;background:#25c4ad;transition:width .08s linear}
`;
let overlay=null,button=null,canvas=null,ctx=null,stateLabel=null,bar=null,holdTimer=null,raf=0,startAt=0,completed=false,activePointer=null,earthImage=null,earthPixels=null,texturePromise=null,angle=0,modeAtStart="day";
function currentMode(){return document.body.classList.contains("night-mode")?"night":"day"}
function apply(mode){const night=mode==="night";document.body.classList.toggle("night-mode",night);try{localStorage.setItem(KEY,night?"night":"day")}catch{}document.documentElement.style.colorScheme=night?"dark":"light";if(button){const modeIcon=button.querySelector(".p2p-theme-mode");if(modeIcon)modeIcon.textContent=night?"☾":"☀";button.setAttribute("aria-label","Press and hold for five seconds to switch "+(night?"to day":"to night")+" mode")}}
function ensureOverlay(){
 if(overlay)return overlay;
 overlay=document.createElement("div");overlay.id="p2p-world-transition";
 overlay.innerHTML='<div class="world-card"><div class="world-brand"><img class="world-logo" src="./p2p-logo.svg" alt="P2P Social logo"><div class="world-brand-copy"><strong>P2P <span>Social</span></strong><small>CONNECT • TRADE • SHARE</small></div></div><p class="world-hint"></p><div class="world-canvas-wrap"><img class="world-modal-art" src="/assets/theme-control.jpg" alt="" aria-hidden="true"><canvas aria-label="Rotating globe using NASA Blue Marble satellite imagery"></canvas></div><div class="world-state">Loading NASA Earth imagery…</div><div class="world-bar"><span></span></div></div>';
 document.body.appendChild(overlay);canvas=overlay.querySelector("canvas");ctx=canvas.getContext("2d");stateLabel=overlay.querySelector(".world-state");bar=overlay.querySelector(".world-bar span");return overlay;
}
function loadEarthTexture(){
 if(earthPixels)return Promise.resolve(earthPixels);
 if(texturePromise)return texturePromise;
 texturePromise=new Promise((resolve,reject)=>{
  const img=new Image();img.crossOrigin="anonymous";
  img.onload=()=>{
   try{
    const source=document.createElement("canvas");source.width=img.naturalWidth;source.height=img.naturalHeight;
    const sourceCtx=source.getContext("2d",{willReadFrequently:true});sourceCtx.drawImage(img,0,0);
    earthPixels={data:sourceCtx.getImageData(0,0,source.width,source.height).data,width:source.width,height:source.height};
    earthImage=img;resolve(earthPixels);
   }catch(err){reject(new Error("NASA image could not be read by the browser: "+err.message))}
  };
  img.onerror=()=>reject(new Error("NASA Blue Marble image could not be loaded"));
  img.src=EARTH_TEXTURE_URL;
 }).catch(err=>{texturePromise=null;throw err});
 return texturePromise;
}
function resizeCanvas(){
 const box=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.5),size=Math.max(220,Math.round(Math.min(box.width||280,box.height||280)*dpr));
 if(canvas.width!==size||canvas.height!==size){canvas.width=size;canvas.height=size}
}
function renderGlobe(){
 if(!ctx||!canvas||!earthPixels)return;
 resizeCanvas();const w=canvas.width,h=canvas.height,cx=w/2,cy=h/2,r=Math.min(w,h)*.465;
 const output=ctx.createImageData(w,h),dst=output.data,src=earthPixels.data,tw=earthPixels.width,th=earthPixels.height;
 const dark=currentMode()==="night",cosRot=Math.cos(angle),sinRot=Math.sin(angle);
 for(let y=0;y<h;y++){
  const ny=(cy-y)/r;if(Math.abs(ny)>1)continue;
  for(let x=0;x<w;x++){
   const nx=(x-cx)/r,rr=nx*nx+ny*ny;if(rr>1)continue;
   const nz=Math.sqrt(1-rr);
   const lon=Math.atan2(nx*cosRot+nz*sinRot,nz*cosRot-nx*sinRot);
   const lat=Math.asin(ny);
   let u=((lon/(Math.PI*2)+.5)*tw)|0;u=(u%tw+tw)%tw;
   const v=Math.max(0,Math.min(th-1,((.5-lat/Math.PI)*th)|0));
   const si=(v*tw+u)*4,di=(y*w+x)*4;
   const shade=dark?.30+.20*nz:Math.min(1,.72+.28*nz);
   dst[di]=src[si]*shade;dst[di+1]=src[si+1]*shade;dst[di+2]=src[si+2]*shade;dst[di+3]=255;
  }
 }
 ctx.clearRect(0,0,w,h);ctx.putImageData(output,0,0);
 const glow=ctx.createRadialGradient(cx-r*.84,cy-r*.88,r*.72,cx,cy,r*1.08);
 glow.addColorStop(0,"rgba(255,255,255,0)");glow.addColorStop(.88,dark?"rgba(90,151,190,.08)":"rgba(210,245,255,.12)");glow.addColorStop(1,dark?"rgba(106,183,225,.75)":"rgba(224,249,255,.95)");
 ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.strokeStyle=glow;ctx.lineWidth=Math.max(2,w*.018);ctx.stroke();
}
function animate(){
 if(!startAt||completed)return;
 const p=Math.min(1,(performance.now()-startAt)/5000);
 angle=(modeAtStart==="night"?Math.PI:0)+Math.PI*p;
 renderGlobe();if(bar)bar.style.width=(p*100)+"%";
 raf=requestAnimationFrame(animate);
}
function startHold(e){
 if(e.button!==undefined&&e.button!==0)return;if(holdTimer||completed)return;e.preventDefault();
 activePointer=e.pointerId??"keyboard";try{if(e.pointerId!==undefined)button.setPointerCapture(e.pointerId)}catch{}
 modeAtStart=currentMode();startAt=performance.now();ensureOverlay().classList.add("p2p-world-active");
 stateLabel.classList.remove("p2p-activated");stateLabel.textContent="Loading NASA satellite imagery…";if(bar)bar.style.width="0%";
 loadEarthTexture().then(()=>{if(!holdTimer&&!completed)return;stateLabel.textContent="";renderGlobe();animate()}).catch(err=>{console.error("NASA Earth image could not load",err);stateLabel.textContent="NASA Earth image unavailable. Check your connection and reload.";});
 holdTimer=setTimeout(()=>{
  completed=true;holdTimer=null;if(raf)cancelAnimationFrame(raf);raf=0;
  const next=modeAtStart==="night"?"day":"night";apply(next);stateLabel.textContent="Activated";stateLabel.classList.remove("p2p-activated");void stateLabel.offsetWidth;stateLabel.classList.add("p2p-activated");
  if(bar)bar.style.width="100%";renderGlobe();
 },5000);
}
function endHold(e){
 if(!holdTimer&&!completed)return;if(activePointer!==null&&e&&e.pointerId!==undefined&&activePointer!==e.pointerId)return;activePointer=null;
 if(holdTimer){clearTimeout(holdTimer);holdTimer=null;if(raf)cancelAnimationFrame(raf);raf=0;overlay?.classList.remove("p2p-world-active");}
 else if(completed){setTimeout(()=>{overlay?.classList.remove("p2p-world-active");if(stateLabel){stateLabel.textContent="";stateLabel.classList.remove("p2p-activated")}if(bar)bar.style.width="0%"},1700)}
 completed=false;startAt=0;
}
function init(){
 if(!document.getElementById("p2p-global-theme-css")){const style=document.createElement("style");style.id="p2p-global-theme-css";style.textContent=css;document.head.appendChild(style)}
 let saved="day";try{saved=localStorage.getItem(KEY)||"day"}catch{}document.body.classList.toggle("night-mode",saved==="night");document.documentElement.style.colorScheme=saved==="night"?"dark":"light";
 button=document.getElementById("p2p-global-theme-toggle");if(!button){button=document.createElement("button");button.id="p2p-global-theme-toggle";button.type="button";document.body.appendChild(button)}
 button.innerHTML='<img class="p2p-theme-earth" src="/assets/theme-control.jpg" alt="" aria-hidden="true"><span class="p2p-theme-mode" aria-hidden="true">'+(saved==="night"?"☾":"☀")+'</span>';button.setAttribute("aria-label","Press and hold for five seconds to switch day and night mode");button.title="Press and hold for 5 seconds";
 button.addEventListener("pointerdown",startHold);window.addEventListener("pointerup",endHold,true);window.addEventListener("pointercancel",endHold,true);window.addEventListener("blur",()=>endHold(),true);document.addEventListener("visibilitychange",()=>{if(document.hidden)endHold()},true);button.addEventListener("lostpointercapture",()=>{if(holdTimer)endHold()},true);button.addEventListener("contextmenu",e=>e.preventDefault());button.addEventListener("keydown",e=>{if((e.key===" "||e.key==="Enter")&&!e.repeat)startHold(e)});button.addEventListener("keyup",e=>{if(e.key===" "||e.key==="Enter")endHold(e)});
 window.p2pSetTheme=apply;window.p2pToggleTheme=()=>apply(currentMode()==="night"?"day":"night");
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();