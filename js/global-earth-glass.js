/* P2P Social shared rotating 3D Earth backdrop. */
(function(){
  if(document.getElementById("p2pGlobalEarthBackdrop"))return;
  const body=document.body;
  if(!body)return;
  const back=document.createElement("div");
  back.id="p2pGlobalEarthBackdrop";
  back.setAttribute("aria-hidden","true");
  const mount=document.createElement("div");
  mount.id="p2pGlobalEarth";
  back.appendChild(mount);
  body.insertBefore(back,body.firstChild);
  function init(){
    if(typeof Globe!=="function")return;
    try{
      const globe=Globe()(mount).width(window.innerWidth).height(window.innerHeight)
        .backgroundColor("rgba(0,0,0,0)")
        .globeImageUrl("https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg")
        .showAtmosphere(true).atmosphereColor("#42c9b0").atmosphereAltitude(.13);
      const syncTheme=()=>globe.globeImageUrl(body.classList.contains("night-mode")
        ?"https://unpkg.com/three-globe/example/img/earth-night.jpg"
        :"https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg");
      syncTheme();
      new MutationObserver(syncTheme).observe(body,{attributes:true,attributeFilter:["class"]});
      const controls=globe.controls();
      controls.autoRotate=true;controls.autoRotateSpeed=.32;
      controls.enableRotate=false;controls.enableZoom=false;controls.enablePan=false;
      globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio||1,1.15));
      globe.renderer().setClearColor(0x000000,0);
      globe.pointOfView({lat:14,lng:18,altitude:3.45});
      let frame=0;
      window.addEventListener("resize",()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>globe.width(window.innerWidth).height(window.innerHeight));},{passive:true});
      document.addEventListener("visibilitychange",()=>{controls.autoRotate=!document.hidden;});
    }catch(error){console.error("P2P Social Earth backdrop:",error);}
  }
  const script=document.createElement("script");
  script.src="https://unpkg.com/globe.gl";script.async=true;script.onload=init;
  script.onerror=()=>console.warn("P2P Social Earth library could not load.");
  document.head.appendChild(script);
})();
