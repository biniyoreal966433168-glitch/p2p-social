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
    style.textContent='#p2pNetworkOffline{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(7,24,28,.97);color:#fff;font-family:Arial,sans-serif;text-align:center}#p2pNetworkOffline .p2p-network-card{width:min(100%,390px);padding:30px 24px;border:1px solid rgba(255,255,255,.16);border-radius:22px;background:#102d2b;box-shadow:0 20px 70px rgba(0,0,0,.4)}#p2pNetworkOffline .p2p-network-logo{display:block;width:88px;height:88px;object-fit:contain;margin:0 auto 20px;filter:drop-shadow(0 8px 20px rgba(0,0,0,.28))}#p2pNetworkOffline h2{font-size:21px;margin:0 0 10px}#p2pNetworkOffline p{font-size:14px;line-height:1.6;color:#c8ddda;margin:0 0 20px}#p2pNetworkOffline .p2p-network-spin{width:24px;height:24px;border:3px solid rgba(255,255,255,.25);border-top-color:#55d6bd;border-radius:50%;margin:0 auto 12px;animation:p2pNetSpin .8s linear infinite}@keyframes p2pNetSpin{to{transform:rotate(360deg)}}#p2pNetworkOffline .p2p-network-small{font-size:12px;color:#9ebbb6}body.p2p-network-offline{overflow:hidden!important}';
    document.head.appendChild(style);
    overlay=document.createElement('div');
    overlay.id='p2pNetworkOffline';
    overlay.setAttribute('role','alert');
    overlay.setAttribute('aria-live','assertive');
    overlay.innerHTML='<div class="p2p-network-card"><img class="p2p-network-logo" src="/p2p-logo.svg" alt="P2P Social logo" width="88" height="88" fetchpriority="high"><h2>No internet connection</h2><p>P2P Social is offline. Check your internet connection. Your current page will return automatically when the connection is restored.</p><div class="p2p-network-spin"></div><div class="p2p-network-small">Reconnecting…</div></div>';
    document.body.appendChild(overlay);
    return overlay;
  }
  function show(){ensureOverlay().style.display='flex';document.body.classList.add('p2p-network-offline');}
  function hide(){if(overlay) overlay.style.display='none';document.body.classList.remove('p2p-network-offline');}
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
        hide();
      }catch(e){clearTimeout(timeout);show();}
    }finally{checking=false;}
  }
  window.addEventListener('offline',show);
  window.addEventListener('online',function(){check();});
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check();});
  function start(){if(navigator.onLine===false)show();check();timer=setInterval(check,12000);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();