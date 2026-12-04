(function(){
  const KEY="p2p-social-theme";
  const css=`
    body.night-mode{background:#111827!important;color:#e5e7eb!important;color-scheme:dark}
    body.night-mode :is(header,main,section,article,aside,nav,footer,.card,.container,.modal,.modal-content,.box,.panel,.form-container,.auth-container,.message-list,.chat-container,.order-card,.market-card,.profile-card,.settings-card,.content,.wrapper,.chat-list,.sidebar,.settings-item,.modal-box,.history-box,.order-box,.create-box,.post-card,.feedback-summary,.feedback-item){background-color:#1f2937!important;color:#e5e7eb!important}
    body.night-mode :is(input,select,textarea){background-color:#273449!important;color:#f3f4f6!important;border-color:#4b5563!important;color-scheme:dark}
    body.night-mode :is(.muted,.subtitle,.description,.hint,.text-muted){color:#cbd5e1!important}
    .p2p-theme-logo{cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
  `;
  function apply(mode){
    const night=mode==="night";
    document.body.classList.toggle("night-mode",night);
    try{localStorage.setItem(KEY,night?"night":"day")}catch{}
  }
  function init(){
    if(!document.getElementById("p2p-global-theme-css")){
      const style=document.createElement("style");
      style.id="p2p-global-theme-css";
      style.textContent=css;
      document.head.appendChild(style);
    }
    try{if(localStorage.getItem(KEY)==="night")document.body.classList.add("night-mode")}catch{}
    // Remove the old floating moon/sun switch. The P2P Social logo is now the theme control.
    document.getElementById("p2p-global-theme-toggle")?.remove();
    let lastTap=0;
    document.addEventListener("click",event=>{
      const logo=event.target.closest(".logo, .auth-logo, img[alt='P2P Social Logo'], .brand-logo");
      if(!logo)return;
      const now=Date.now();
      if(now-lastTap>450){lastTap=now;return}
      lastTap=0;
      event.preventDefault();
      apply(document.body.classList.contains("night-mode")?"day":"night");
    },true);
    document.querySelectorAll(".logo, .auth-logo, img[alt='P2P Social Logo'], .brand-logo").forEach(logo=>{
      logo.classList.add("p2p-theme-logo");
      logo.title="Double-tap the P2P Social logo to change theme";
    });
    window.p2pSetTheme=apply;
    window.p2pToggleTheme=()=>apply(document.body.classList.contains("night-mode")?"day":"night");
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();