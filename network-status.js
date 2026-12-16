/* P2P Social global network status. This is separate from the Buy/Sell -> Messages transition loader. */
(function(){
  'use strict';
  if (window.__P2P_NETWORK_STATUS__) return;
  window.__P2P_NETWORK_STATUS__ = true;
  var overlay, checking=false, timer;
  function ensureOverlay(){
    if(overlay && overlay.isConnected) return overlay;
    var style=document.createElement('style');
    style.id='p2p-network-status-style';
    style.textContent='#p2pNetworkOffline{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;height:100dvh!important;min-height:100dvh!important;z-index:2147483647!important;display:none;align-items:center;justify-content:center;padding:24px;background:linear-gradient(145deg,#064e46 0%,#087f73 55%,#10a889 100%);color:#fff;font-family:Arial,sans-serif;text-align:center}#p2pNetworkOffline .p2p-network-card{width:min(100%,420px);padding:34px 24px;border:1px solid rgba(255,255,255,.2);border-radius:26px;background:rgba(4,61,55,.42);box-shadow:0 24px 80px rgba(0,0,0,.24);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}#p2pNetworkOffline .p2p-network-brand{display:flex;align-items:center;justify-content:center;gap:13px;margin:0 auto 30px;text-align:left}#p2pNetworkOffline .p2p-network-logo{display:block;width:76px;height:76px;border-radius:22px;object-fit:contain;flex-shrink:0;filter:drop-shadow(0 8px 20px rgba(0,0,0,.2))}#p2pNetworkOffline .p2p-network-brand-copy{display:flex;flex-direction:column;gap:5px}#p2pNetworkOffline .p2p-network-brand-copy strong{font-size:25px;font-weight:800;letter-spacing:-.4px;white-space:nowrap}#p2pNetworkOffline .p2p-network-brand-copy strong span{color:#b9fff1}#p2pNetworkOffline .p2p-network-brand-copy small{font-size:9px;font-weight:700;letter-spacing:.7px;color:#d5f7f0;white-space:nowrap}#p2pNetworkOffline h2{font-size:22px;margin:0 0 10px}#p2pNetworkOffline p{font-size:14px;line-height:1.65;color:#e0f5f1;margin:0 0 22px}#p2pNetworkOffline .p2p-network-spin{width:28px;height:28px;border:3px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;margin:0 auto 13px;animation:p2pNetSpin .8s linear infinite}@keyframes p2pNetSpin{to{transform:rotate(360deg)}}#p2pNetworkOffline .p2p-network-small{font-size:12px;color:#d1eee8}body.p2p-network-offline{overflow:hidden!important}@media(max-width:420px){#p2pNetworkOffline .p2p-network-logo{width:64px;height:64px;border-radius:19px}#p2pNetworkOffline .p2p-network-brand-copy strong{font-size:22px}#p2pNetworkOffline .p2p-network-card{padding:30px 19px}}';
    document.head.appendChild(style);
    overlay=document.createElement('div');
    overlay.id='p2pNetworkOffline';
    overlay.setAttribute('role','alert');
    overlay.setAttribute('aria-live','assertive');
    overlay.innerHTML='<div class="p2p-network-card"><div class="p2p-network-brand"><img class="p2p-network-logo" src="./p2p-logo.svg" alt="P2P Social logo" width="76" height="76" fetchpriority="high"><span class="p2p-network-brand-copy"><strong>P2P <span>Social</span></strong><small>CONNECT • TRADE • SHARE</small></span></div><h2>Loading P2P Social…</h2><p>Connecting securely. Please wait.</p><div class="p2p-network-spin"></div><div class="p2p-network-small">Checking network connection…</div></div>';
    document.body.appendChild(overlay);
    attachHiddenBypass();
    return overlay;
  }
  function show(networkRestricted){
    var el=ensureOverlay();
    el.querySelector('h2').textContent=networkRestricted==='loading'?'Loading P2P Social…':networkRestricted===true?'5G connection required':'No internet connection';
    el.querySelector('p').textContent=networkRestricted==='loading'?'Connecting securely. Please wait.':networkRestricted===true
      ?'P2P Social is available to regular users on a detected 5G mobile connection. Switch to 5G mobile data and turn off Wi-Fi.'
      :'P2P Social is offline. Check your internet connection. Your current page will return automatically when the connection is restored.';
    var spinner=el.querySelector('.p2p-network-spin');
    if(spinner)spinner.style.display=networkRestricted===true?'none':'block';
    var small=el.querySelector('.p2p-network-small');
    if(small)small.textContent=networkRestricted==='loading'?'Checking network connection…':networkRestricted===true?'Network access restricted':'Reconnecting…';
    el.style.display='flex';
    document.body.classList.add('p2p-network-offline');
  }
  function hide(){if(overlay) overlay.style.display='none';document.body.classList.remove('p2p-network-offline');}
  var adminCache={token:'',value:false,checkedAt:0};
  /* Hidden three-tap bypass for the 5G gate; no on-screen hint or label. */
  var networkGateBypassed=false,logoTapCount=0,logoTapTimer=null;
  function attachHiddenBypass(){
    var logo=overlay&&overlay.querySelector('.p2p-network-logo');
    if(!logo||logo.dataset.p2pTripleTapBound==='1')return;
    logo.dataset.p2pTripleTapBound='1';
    logo.addEventListener('click',function(){
      if(networkGateBypassed)return;
      logoTapCount++;
      if(logoTapTimer)clearTimeout(logoTapTimer);
      if(logoTapCount>=3){
        networkGateBypassed=true;
        logoTapCount=0;
        if(logoTapTimer)clearTimeout(logoTapTimer);
        logoTapTimer=null;
        hide();
        return;
      }
      logoTapTimer=setTimeout(function(){logoTapCount=0;logoTapTimer=null;},1200);
    });
  }
  var SUPABASE_URL='https://mbsvuwrgigqfporxwpfr.supabase.co';
  var SUPABASE_KEY='sb_publishable_iclqtQHDwK5IEve0cNjrgQ_CdUDCuBa';
  function getStoredSession(){
    try{
      var key='sb-mbsvuwrgigqfporxwpfr-auth-token';
      var raw=localStorage.getItem(key);
      if(!raw){
        for(var i=0;i<localStorage.length;i++){
          var candidate=localStorage.key(i);
          if(candidate && candidate.indexOf('sb-')===0 && candidate.endsWith('-auth-token')){raw=localStorage.getItem(candidate);break;}
        }
      }
      var value=raw?JSON.parse(raw):null;
      return value && value.access_token && value.user ? value : null;
    }catch(e){return null;}
  }
  async function isVerifiedAdmin(){
    var session=getStoredSession(),token=session&&session.access_token;
    if(!token)return false;
    if(adminCache.token===token && Date.now()-adminCache.checkedAt<60000)return adminCache.value;
    var allowed=false;
    try{
      var userResponse=await fetch(SUPABASE_URL+'/auth/v1/user',{headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+token},cache:'no-store'});
      if(!userResponse.ok)throw Error('Session verification failed');
      var authUser=await userResponse.json();
      if(!authUser || !authUser.id)throw Error('No authenticated user');
      var profileResponse=await fetch(SUPABASE_URL+'/rest/v1/profiles?select=is_admin,role,username&id=eq.'+encodeURIComponent(authUser.id)+'&limit=1',{
        headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store'
      });
      if(!profileResponse.ok)throw Error('Admin role verification failed');
      var rows=await profileResponse.json(),profile=Array.isArray(rows)?rows[0]:null;
      allowed=!!profile && (profile.is_admin===true || ['admin','administrator','super_admin','superadmin','owner'].indexOf(String(profile.role||'').toLowerCase())!==-1 || String(profile.username||'').replace(/^@/,'').toLowerCase()==='p2p_social_admin');
    }catch(e){console.warn('P2P Social admin network exception check:',e.message);}
    adminCache={token:token,value:allowed,checkedAt:Date.now()};
    return allowed;
  }
  function isFiveGLike(){
    var connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
    if(!connection)return false;
    var type=String(connection.type||'').toLowerCase();
    var effective=String(connection.effectiveType||'').toLowerCase();
    if(type==='wifi'||type==='ethernet'||type==='none'||type==='unknown')return false;
    if(type!=='cellular' && !/5g/.test(type+' '+effective))return false;
    if(/5g/.test(type+' '+effective))return true;
    /* Browser fallback: cellular + fast 4G-class throughput is only a 5G-like estimate. */
    return type==='cellular' && effective==='4g' && Number(connection.downlink)>=10;
  }
  async function enforceNetworkPolicy(){
    if(networkGateBypassed)return true;
    if(await isVerifiedAdmin())return true;
    if(isFiveGLike())return true;
    show(true);
    return false;
  }
  async function check(){
    if(checking || !document.body) return;
    checking=true;
    try{
      if(navigator.onLine===false){show();return;}
      var controller=new AbortController();
      var timeout=setTimeout(function(){controller.abort();},6500);
      try{
        await fetch(new URL('/?p2p_network_check='+Date.now(), location.origin).toString(),{
          method:'HEAD',cache:'no-store',credentials:'same-origin',signal:controller.signal
        });
        clearTimeout(timeout);
        if(await enforceNetworkPolicy())hide();
      }catch(e){clearTimeout(timeout);show();}
    }finally{checking=false;}
  }
  window.addEventListener('offline',show);
  window.addEventListener('online',function(){check();});
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check();});
  function start(){if(navigator.onLine===false){show();}else{show('loading');}check();timer=setInterval(check,12000);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();