(function(){
"use strict";
const KEY="p2p-social-theme";
const DATA_URL="https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";
const css=`
body.night-mode{background:#111827!important;color:#e5e7eb!important;color-scheme:dark}
body.night-mode :is(header,main,section,article,aside,nav,footer,.card,.container,.modal,.modal-content,.box,.panel,.form-container,.auth-container,.message-list,.chat-container,.order-card,.market-card,.profile-card,.settings-card,.content,.wrapper,.chat-list,.sidebar,.settings-item,.modal-box,.history-box,.order-box,.create-box,.post-card,.feedback-summary,.feedback-item){background-color:#1f2937!important;color:#e5e7eb!important}
body.night-mode :is(input,select,textarea){background-color:#273449!important;color:#f3f4f6!important;border-color:#4b5563!important;color-scheme:dark}
body.night-mode :is(.muted,.subtitle,.description,.hint,.text-muted){color:#cbd5e1!important}
#p2p-global-theme-toggle{position:fixed;right:12px;bottom:78px;z-index:2100;border:1px solid #087f73;border-radius:999px;background:#087f73;color:#fff;font:600 13px/1.2 system-ui,sans-serif;padding:10px 13px;box-shadow:0 2px 10px #0002;cursor:pointer;touch-action:manipulation;user-select:none}
body.night-mode #p2p-global-theme-toggle{background:#263746;color:#fff;border-color:#4f8e87}
#p2p-world-transition{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;padding:18px;background:#071321;color:#fff;font-family:system-ui,sans-serif;text-align:center;touch-action:none;overflow:hidden}
#p2p-world-transition.p2p-world-active{display:flex}
#p2p-world-transition .world-card{width:min(100%,420px);padding:26px 16px;background:#0b1c2d;border:1px solid #29445a;border-radius:22px}
#p2p-world-transition .world-title{font-size:20px;font-weight:750;margin:0 0 8px}
#p2p-world-transition .world-hint{font-size:13px;line-height:1.5;color:#c4d6e5;margin:0 0 18px}
#p2p-world-transition .world-canvas-wrap{width:min(76vw,300px);height:min(76vw,300px);margin:0 auto 18px;border-radius:50%;overflow:hidden}
#p2p-world-transition canvas{display:block;width:100%;height:100%}
#p2p-world-transition .world-state{font-size:13px;font-weight:650;min-height:20px;color:#fff}
#p2p-world-transition .world-bar{height:4px;overflow:hidden;background:#ffffff20;border-radius:9px;margin:13px auto 0;max-width:210px}
#p2p-world-transition .world-bar span{display:block;width:0;height:100%;background:#25c4ad}
@media(max-width:380px){#p2p-world-transition{padding:12px}#p2p-world-transition .world-card{padding:22px 10px}}
`;
let overlay=null,button=null,canvas=null,ctx=null,stateLabel=null,bar=null,holdTimer=null,raf=0,startAt=0,completed=false,activePointer=null,geoData=null,geoPromise=null,angle=0,modeAtStart="day";
function currentMode(){return document.body.classList.contains("night-mode")?"night":"day"}
function apply(mode){const night=mode==="night";document.body.classList.toggle("night-mode",night);try{localStorage.setItem(KEY,night?"night":"day")}catch{}document.documentElement.style.colorScheme=night?"dark":"light";if(button)button.textContent="▌│█║▌║▌║"}
function ensureOverlay(){
 if(overlay)return overlay;
 overlay=document.createElement("div");overlay.id="p2p-world-transition";
 overlay.innerHTML='<div class="world-card"><div class="world-title">P2P Social</div><p class="world-hint">Hold for five seconds to turn the real world map.</p><div class="world-canvas-wrap"><canvas aria-label="Globe rendered from real Natural Earth country boundaries"></canvas></div><div class="world-state">Loading geographic boundaries…</div><div class="world-bar"><span></span></div></div>';
 document.body.appendChild(overlay);canvas=overlay.querySelector("canvas");ctx=canvas.getContext("2d");stateLabel=overlay.querySelector(".world-state");bar=overlay.querySelector(".world-bar span");return overlay;
}
function loadCountries(){
 if(geoData)return Promise.resolve(geoData);
 if(geoPromise)return geoPromise;
 geoPromise=fetch(DATA_URL,{cache:"force-cache"}).then(r=>{if(!r.ok)throw new Error("Map data request failed: HTTP "+r.status);return r.json()}).then(data=>{if(!data||data.type!=="FeatureCollection"||!Array.isArray(data.features)||!data.features.length)throw new Error("Country boundary data is invalid");geoData=data;return data}).catch(err=>{geoPromise=null;throw err});
 return geoPromise;
}
function resizeCanvas(){
 const box=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2),size=Math.max(220,Math.round(Math.min(box.width||280,box.height||280)*dpr));
 if(canvas.width!==size||canvas.height!==size){canvas.width=size;canvas.height=size}
}
function polygonPath(ring,cx,cy,r,rot){
 ctx.beginPath();let open=false,prev=null;
 for(const point of ring){const lon=point[0]*Math.PI/180+rot,lat=point[1]*Math.PI/180;
 const x=Math.cos(lat)*Math.sin(lon),y=Math.sin(lat),z=Math.cos(lat)*Math.cos(lon);
 if(z<=0){open=false;prev=null;continue}
 const px=cx+r*x,py=cy-r*y;
 if(!open){ctx.moveTo(px,py);open=true}else ctx.lineTo(px,py);
 prev=[px,py];
 }
 if(open&&prev)ctx.closePath();
}
function renderGlobe(){
 if(!ctx||!canvas||!geoData)return;
 resizeCanvas();const w=canvas.width,h=canvas.height,cx=w/2,cy=h/2,r=Math.min(w,h)*.47;
 ctx.clearRect(0,0,w,h);
 ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.clip();
 ctx.fillStyle=currentMode()==="night"?"#071a2b":"#1477a5";ctx.fillRect(cx-r,cy-r,2*r,2*r);
 ctx.strokeStyle=currentMode()==="night"?"#8aa5b8":"#d8e7dc";ctx.lineWidth=Math.max(.65,w/420);
 ctx.fillStyle=currentMode()==="night"?"#607d72":"#a9b98c";
 for(const feature of geoData.features){const g=feature.geometry;if(!g)continue;const polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[];
 for(const poly of polys){if(!poly||!poly[0])continue;polygonPath(poly[0],cx,cy,r,angle);ctx.fill();ctx.stroke();}}
 ctx.restore();
 ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.strokeStyle=currentMode()==="night"?"#7896ad":"#d7e9f2";ctx.lineWidth=Math.max(1,w/280);ctx.stroke();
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
 stateLabel.textContent="Loading real country boundaries…";if(bar)bar.style.width="0%";
 loadCountries().then(()=>{if(!holdTimer&&!completed)return;stateLabel.textContent=modeAtStart==="night"?"Night → Day":"Day → Night";renderGlobe();animate()}).catch(err=>{console.error("Real world map could not load",err);stateLabel.textContent="Real map data unavailable. Check your connection.";});
 holdTimer=setTimeout(()=>{
  completed=true;holdTimer=null;if(raf)cancelAnimationFrame(raf);raf=0;
  const next=modeAtStart==="night"?"day":"night";apply(next);stateLabel.textContent=next==="night"?"Night mode activated":"Day mode activated";
  if(bar)bar.style.width="100%";renderGlobe();
 },5000);
}
function endHold(e){
 if(!holdTimer&&!completed)return;if(activePointer!==null&&e&&e.pointerId!==undefined&&activePointer!==e.pointerId)return;activePointer=null;
 if(holdTimer){clearTimeout(holdTimer);holdTimer=null;if(raf)cancelAnimationFrame(raf);raf=0;overlay?.classList.remove("p2p-world-active");}
 else if(completed){setTimeout(()=>{overlay?.classList.remove("p2p-world-active");if(stateLabel)stateLabel.textContent="Hold to change day and night";if(bar)bar.style.width="0%"},600)}
 completed=false;startAt=0;
}
function init(){
 if(!document.getElementById("p2p-global-theme-css")){const style=document.createElement("style");style.id="p2p-global-theme-css";style.textContent=css;document.head.appendChild(style)}
 let saved="day";try{saved=localStorage.getItem(KEY)||"day"}catch{}document.body.classList.toggle("night-mode",saved==="night");document.documentElement.style.colorScheme=saved==="night"?"dark":"light";
 button=document.getElementById("p2p-global-theme-toggle");if(!button){button=document.createElement("button");button.id="p2p-global-theme-toggle";button.type="button";document.body.appendChild(button)}
 button.textContent="▌│█║▌║▌║";button.setAttribute("aria-label","Press and hold for five seconds to switch day and night mode");button.title="Press and hold for 5 seconds";
 button.addEventListener("pointerdown",startHold);button.addEventListener("pointerup",endHold);button.addEventListener("pointercancel",endHold);button.addEventListener("lostpointercapture",endHold);button.addEventListener("contextmenu",e=>e.preventDefault());button.addEventListener("keydown",e=>{if((e.key===" "||e.key==="Enter")&&!e.repeat)startHold(e)});button.addEventListener("keyup",e=>{if(e.key===" "||e.key==="Enter")endHold(e)});
 window.p2pSetTheme=apply;window.p2pToggleTheme=()=>apply(currentMode()==="night"?"day":"night");
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();