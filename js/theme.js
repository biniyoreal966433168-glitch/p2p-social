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
    #p2p-world-transition .world-globe:before,#p2p-world-transition .world-globe:after{content:none}
    #p2p-world-transition .world-globe canvas{display:block;width:100%;height:100%;border-radius:50%;filter:drop-shadow(0 0 18px rgba(60,160,255,.3))}
    #p2p-world-transition .world-earth-fallback{display:none;position:absolute;inset:0;border-radius:50%;overflow:hidden;background-image:url("https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/january/world.200401.3x5400x2700.jpg");background-repeat:repeat-x;background-size:auto 100%;background-position:0 50%;box-shadow:inset -28px -8px 35px rgba(0,0,0,.62),inset 12px 5px 22px rgba(255,255,255,.18),0 0 32px rgba(50,155,255,.25)}
    #p2p-world-transition .world-globe.earth-fallback-active canvas{display:none}
    #p2p-world-transition .world-globe.earth-fallback-active .world-earth-fallback{display:block}
    #p2p-world-transition.p2p-world-active .world-globe.earth-fallback-active .world-earth-fallback{animation:p2pFallbackRotate 5s ease-in-out forwards}
    @keyframes p2pFallbackRotate{from{background-position:0 50%}to{background-position:100% 50%}}
    #p2p-world-transition .world-stars{position:absolute;inset:-45%;pointer-events:none;opacity:0;transition:opacity 1s;background-image:radial-gradient(1.5px 1.5px at 12% 22%,#fff 98%,transparent),radial-gradient(1px 1px at 76% 18%,#fff 98%,transparent),radial-gradient(1.5px 1.5px at 88% 62%,#fff 98%,transparent),radial-gradient(1px 1px at 32% 78%,#dbeaff 98%,transparent),radial-gradient(2px 2px at 55% 42%,#fff 98%,transparent),radial-gradient(1px 1px at 8% 66%,#fff 98%,transparent),radial-gradient(1px 1px at 68% 88%,#fff 98%,transparent)}
    #p2p-world-transition.world-to-night .world-stars,#p2p-world-transition.world-night .world-stars{opacity:1}
    #p2p-world-transition .world-sun{position:absolute;z-index:2;top:9%;right:12%;font-size:39px;line-height:1;color:#ffd76a;text-shadow:0 0 12px #ffb52e,0 0 28px #ff9e28;backface-visibility:hidden;transition:opacity 1.5s ease}
    #p2p-world-transition .world-ring{display:none}
    #p2p-world-transition.world-to-night .world-sun{opacity:0;transition:opacity 1.8s ease}
    #p2p-world-transition.world-to-day .world-sun{opacity:1;transition:opacity 1.8s ease 2.8s}
    #p2p-world-transition.world-night .world-sun{opacity:0}
    #p2p-world-transition .world-state{font-size:13px;font-weight:650;color:#fff;min-height:20px}
    #p2p-world-transition .world-bar{height:4px;overflow:hidden;background:#ffffff20;border-radius:9px;margin:14px auto 0;max-width:210px}
    #p2p-world-transition .world-bar span{display:block;width:0;height:100%;background:linear-gradient(90deg,#00e5bd,#37a5ff,#d66bff,#ffb347);box-shadow:0 0 15px #3debd2}
    #p2p-world-transition.p2p-world-active .world-bar span{animation:p2pWorldProgress 5s linear forwards}
    #p2p-world-transition.world-complete .world-bar span{width:100%;animation:none}
    @keyframes p2pWorldProgress{to{width:100%}}
    @media(prefers-reduced-motion:reduce){#p2p-world-transition *{animation-duration:.01ms!important;animation-iteration-count:1!important}}\n    @media(max-width:380px){#p2p-world-transition{padding:14px}#p2p-world-transition .world-card{padding:24px 12px}}
  `;
  let holdTimer=null,raf=0,startedAt=0,completed=false,activePointer=null,overlay=null,button=null;
  let stateLabel=null,bar=null,earthRenderer=null,earthAngle=0,earthFrame=0;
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
    overlay.innerHTML=`<div class="world-card"><div class="world-title">P2P Social</div><p class="world-hint">Keep holding to change day and night.</p><div class="world-orbit"><div class="world-globe" role="img" aria-label="Photorealistic three-dimensional Earth"><canvas class="world-earth-canvas"></canvas><span class="world-earth-fallback" aria-hidden="true"></span><span class="world-sun" aria-hidden="true">☀</span></div><div class="world-stars" aria-hidden="true"></div></div><div class="world-state">Rotating world…</div><div class="world-bar"><span></span></div></div>`;
    document.body.appendChild(overlay);
    stateLabel=overlay.querySelector(".world-state");bar=overlay.querySelector(".world-bar span");
    initEarthRenderer();
    return overlay;
  }

  function initEarthRenderer(){
    if(earthRenderer||!overlay)return;
    const canvas=overlay.querySelector(".world-earth-canvas");
    const gl=canvas.getContext("webgl",{alpha:true,antialias:true,powerPreference:"high-performance"});
    if(!gl){overlay.querySelector(".world-globe")?.classList.add("earth-fallback-active");return;}
    const vs="attribute vec3 p;attribute vec2 uv0;uniform mat4 mvp;varying vec2 vuv;varying vec3 n;void main(){vuv=uv0;n=normalize(p);gl_Position=mvp*vec4(p,1.0);}";
    const fs="precision highp float;varying vec2 vuv;varying vec3 n;uniform sampler2D dayMap;uniform sampler2D nightMap;uniform float angle;void main(){vec2 uv=vuv;vec3 day=texture2D(dayMap,uv).rgb;vec3 night=texture2D(nightMap,uv).rgb;float lon=(uv.x-0.5)*6.2831853;float lat=(0.5-uv.y)*3.1415926;vec3 normal=normalize(vec3(cos(lat)*sin(lon),sin(lat),cos(lat)*cos(lon)));float a=angle;vec3 rotatedNormal=vec3(cos(a)*normal.x+sin(a)*normal.z,normal.y,-sin(a)*normal.x+cos(a)*normal.z);vec3 lightDir=normalize(vec3(0.25,0.18,1.0));float illum=dot(rotatedNormal,lightDir);float dayFactor=smoothstep(-0.18,0.16,illum);vec3 color=mix(night,day,dayFactor);float rim=pow(1.0-max(dot(normal,normalize(vec3(0.0,0.0,1.0))),0.0),3.0);color+=vec3(0.10,0.35,0.85)*rim*0.12;gl_FragColor=vec4(color,1.0);}";
    function shader(type,src){const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh}
    try{
      const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
      const positions=[],uvs=[],indices=[],rings=72,segments=112;
      for(let y=0;y<=rings;y++){const v=y/rings,phi=v*Math.PI;for(let x=0;x<=segments;x++){const u=x/segments,theta=u*Math.PI*2;positions.push(Math.sin(phi)*Math.sin(theta),Math.cos(phi),Math.sin(phi)*Math.cos(theta));uvs.push(u,v)}}
      for(let y=0;y<rings;y++)for(let x=0;x<segments;x++){const a=y*(segments+1)+x,b=a+segments+1;indices.push(a,a+1,b,a+1,b+1,b)}
      function buffer(data,target){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,target===gl.ELEMENT_ARRAY_BUFFER?gl.STATIC_DRAW:gl.STATIC_DRAW);return b}
      gl.useProgram(program);
      buffer(new Float32Array(positions),gl.ARRAY_BUFFER);const pLoc=gl.getAttribLocation(program,"p");gl.enableVertexAttribArray(pLoc);gl.vertexAttribPointer(pLoc,3,gl.FLOAT,false,0,0);
      const uvBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,uvBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(uvs),gl.STATIC_DRAW);const uvLoc=gl.getAttribLocation(program,"uv0");gl.enableVertexAttribArray(uvLoc);gl.vertexAttribPointer(uvLoc,2,gl.FLOAT,false,0,0);
      const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
      function makeEarthTexture(){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t}
      const dayTexture=makeEarthTexture(),nightTexture=makeEarthTexture();
      const dayImg=new Image();dayImg.crossOrigin="anonymous";dayImg.decoding="async";dayImg.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,dayTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,dayImg);gl.generateMipmap(gl.TEXTURE_2D);drawEarth()};dayImg.onerror=()=>{console.error("NASA Blue Marble daytime texture failed to load");overlay.querySelector(".world-globe")?.classList.add("earth-fallback-active");if(stateLabel)stateLabel.textContent="NASA Earth image unavailable"};dayImg.src="https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/january/world.200401.3x5400x2700.jpg";
      const nightImg=new Image();nightImg.crossOrigin="anonymous";nightImg.decoding="async";nightImg.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,nightTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,nightImg);gl.generateMipmap(gl.TEXTURE_2D);drawEarth()};nightImg.onerror=()=>{console.error("NASA Black Marble night texture failed to load");if(stateLabel)stateLabel.textContent="NASA night imagery unavailable"};nightImg.src="https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg";
      const mvpLoc=gl.getUniformLocation(program,"mvp"),angleLoc=gl.getUniformLocation(program,"angle"),dayMapLoc=gl.getUniformLocation(program,"dayMap"),nightMapLoc=gl.getUniformLocation(program,"nightMap");
      function drawEarth(){if(!overlay?.classList.contains("p2p-world-active"))return;const w=canvas.clientWidth||280,h=canvas.clientHeight||280,dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,dayTexture);gl.uniform1i(dayMapLoc,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,nightTexture);gl.uniform1i(nightMapLoc,1);const c=Math.cos(earthAngle),q=Math.sin(earthAngle);const m=new Float32Array([c,0,-q,0,0,1,0,0,q,0,c,0,0,0,0,1]);gl.uniformMatrix4fv(mvpLoc,false,m);gl.uniform1f(angleLoc,earthAngle);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)}
      earthRenderer={draw:drawEarth,gl};
    }catch(err){console.warn("Earth WebGL renderer unavailable",err);overlay.querySelector(".world-globe")?.classList.add("earth-fallback-active")}
  }
  function updateProgress(){
    if(!startedAt||completed)return;
    const p=Math.min(1,(performance.now()-startedAt)/5000);
    if(bar)bar.style.width=(p*100)+"%";
    earthAngle=(currentMode()==="night"?Math.PI:0)+(Math.PI*p);
    earthRenderer?.draw();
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
    overlay.classList.toggle("world-night",currentMode()==="night");
    earthAngle=currentMode()==="night"?Math.PI:0;earthRenderer?.draw();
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
      earthAngle=next==="night"?Math.PI:0;earthRenderer?.draw();
      overlay.classList.add("world-complete");
      overlay.classList.toggle("world-night",next==="night");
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
          overlay.classList.toggle("world-night",currentMode()==="night");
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
