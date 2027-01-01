/* P2P Social global network status: compact top indicator; never covers the page. */
(function(){
  'use strict';
  if(window.__P2P_NETWORK_STATUS__)return;
  window.__P2P_NETWORK_STATUS__=true;

  var statusNode=null,checking=false,timer=null;
  function ensureStatus(){
    if(statusNode&&statusNode.isConnected)return statusNode;
    var style=document.createElement('style');
    style.id='p2p-network-status-style';
    style.textContent='#p2pNetworkStatus{position:fixed!important;top:max(6px,env(safe-area-inset-top))!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;z-index:2147483646!important;display:none;align-items:center;max-width:calc(100vw - 16px);padding:4px 9px;border:1px solid rgba(255,255,255,.3);border-radius:999px;background:rgba(105,35,28,.92);color:#fff;font:600 10px/1.25 Arial,sans-serif;letter-spacing:.15px;white-space:nowrap;box-shadow:0 2px 9px rgba(0,0,0,.16);pointer-events:none!important;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}#p2pNetworkStatus[data-state="offline"]{background:rgba(75,30,30,.94)}#p2pNetworkStatus[data-state="restricted"]{background:rgba(105,75,18,.94)}';
    document.head.appendChild(style);
    statusNode=document.createElement('div');
    statusNode.id='p2pNetworkStatus';
    statusNode.setAttribute('role','status');
    statusNode.setAttribute('aria-live','polite');
    document.body.appendChild(statusNode);
    return statusNode;
  }
  function show(networkRestricted){
    var el=ensureStatus();
    var restricted=networkRestricted===true;
    el.textContent=restricted?'5G required':'Offline';
    el.dataset.state=restricted?'restricted':'offline';
    el.style.display='inline-flex';
  }
  function hide(){
    if(statusNode)statusNode.style.display='none';
  }

  var adminCache={token:'',value:false,checkedAt:0};
  var SUPABASE_URL='https://mbsvuwrgigqfporxwpfr.supabase.co';
  var SUPABASE_KEY='sb_publishable_iclqtQHDwK5IEve0cNjrgQ_CdUDCuBa';

  function getStoredSession(){
    try{
      var key='sb-mbsvuwrgigqfporxwpfr-auth-token';
      var raw=localStorage.getItem(key);
      if(!raw){
        for(var i=0;i<localStorage.length;i++){
          var candidate=localStorage.key(i);
          if(candidate&&candidate.indexOf('sb-')===0&&candidate.endsWith('-auth-token')){
            raw=localStorage.getItem(candidate);break;
          }
        }
      }
      var value=raw?JSON.parse(raw):null;
      return value&&value.access_token&&value.user?value:null;
    }catch(e){return null;}
  }

  async function isVerifiedAdmin(){
    var session=getStoredSession(),token=session&&session.access_token;
    if(!token)return false;
    if(adminCache.token===token&&Date.now()-adminCache.checkedAt<60000)return adminCache.value;
    var allowed=false;
    try{
      var userResponse=await fetch(SUPABASE_URL+'/auth/v1/user',{
        headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+token},cache:'no-store'
      });
      if(!userResponse.ok)throw Error('Session verification failed');
      var authUser=await userResponse.json();
      if(!authUser||!authUser.id)throw Error('No authenticated user');
      var profileResponse=await fetch(SUPABASE_URL+'/rest/v1/profiles?select=is_admin,role,username&id=eq.'+encodeURIComponent(authUser.id)+'&limit=1',{
        headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store'
      });
      if(!profileResponse.ok)throw Error('Admin role verification failed');
      var rows=await profileResponse.json(),profile=Array.isArray(rows)?rows[0]:null;
      allowed=!!profile&&(profile.is_admin===true||['admin','administrator','super_admin','superadmin','owner'].indexOf(String(profile.role||'').toLowerCase())!==-1||String(profile.username||'').replace(/^@/,'').toLowerCase()==='p2p_social_admin');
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
    if(type!=='cellular'&&!/5g/.test(type+' '+effective))return false;
    if(/5g/.test(type+' '+effective))return true;
    return type==='cellular'&&effective==='4g'&&Number(connection.downlink)>=10;
  }

  async function enforceNetworkPolicy(){
    if(await isVerifiedAdmin())return true;
    return isFiveGLike();
  }

  async function check(){
    if(checking||!document.body)return;
    checking=true;
    try{
      if(navigator.onLine===false){show(false);return;}
      var controller=new AbortController();
      var timeout=setTimeout(function(){controller.abort();},6500);
      try{
        await fetch(new URL('/?p2p_network_check='+Date.now(),location.origin).toString(),{
          method:'HEAD',cache:'no-store',credentials:'same-origin',signal:controller.signal
        });
        clearTimeout(timeout);
        if(await enforceNetworkPolicy())hide();
        else show(true);
      }catch(e){
        clearTimeout(timeout);
        show(false);
      }
    }finally{checking=false;}
  }

  window.addEventListener('offline',function(){show(false);});
  window.addEventListener('online',function(){check();});
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check();});
  if(navigator.connection&&typeof navigator.connection.addEventListener==='function'){
    navigator.connection.addEventListener('change',function(){check();});
  }
  function start(){
    if(navigator.onLine===false)show(false);
    check();
    timer=setInterval(check,12000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();