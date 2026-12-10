(function(){
"use strict";
const URL="https://mbsvuwrgigqfporxwpfr.supabase.co";
const KEY="sb_publishable_iclqtQHDwK5IEve0cNjrgQ_CdUDCuBa";
const labels={ton_wallet:"TON wallet",usdt_wallet:"USDT wallet",ton_p2p_market:"TON P2P market",usdt_p2p_market:"USDT P2P market",message_photo:"Photos in messages",post_photo:"Photos in posts",message_text:"Text in messages",post_text:"Text in posts",id_verification:"Identity verification"};
let client=null;
let locked={};
function addStyles(){if(document.getElementById("p2pFeatureLockStyles"))return;const s=document.createElement("style");s.id="p2pFeatureLockStyles";s.textContent=`
.p2p-feature-lock-host{position:relative!important;isolation:isolate}
.p2p-feature-lock-host>.p2p-feature-lock-cover{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:10px;background:rgba(247,251,250,.72);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);border:1px solid rgba(8,127,115,.18);border-radius:inherit;color:#173b38;text-align:center;pointer-events:auto}
.p2p-feature-lock-cover .p2p-lock-card{display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 14px;border-radius:12px;background:rgba(255,255,255,.82);box-shadow:0 5px 18px rgba(0,40,35,.12);font-size:11px;font-weight:800}
.p2p-feature-lock-cover svg{width:22px;height:22px;stroke:#087f73;fill:none;stroke-width:1.8}
.p2p-feature-lock-cover small{font-size:9px;font-weight:600;color:#60716f}
.p2p-feature-locked-content{filter:blur(2px)!important;pointer-events:none!important;user-select:none!important}
.p2p-locked-control{filter:blur(1.3px);opacity:.62!important;cursor:not-allowed!important}
.p2p-feature-lock-note{display:flex;align-items:center;gap:8px;padding:9px 11px;margin:0 0 9px;border:1px solid rgba(8,127,115,.2);border-radius:10px;background:rgba(255,255,255,.82);color:#31514d;font-size:10px;font-weight:700}
.p2p-feature-lock-note svg{width:17px;height:17px;flex:0 0 17px;stroke:#087f73;fill:none;stroke-width:1.8}
.p2p-lock-badge{position:absolute;right:3px;top:3px;z-index:4;width:19px;height:19px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.92);border:1px solid rgba(8,127,115,.25);pointer-events:none}
.p2p-lock-badge svg{width:12px;height:12px;stroke:#087f73;fill:none;stroke-width:2}
.p2p-market-lock-card{min-height:118px;border:1px solid rgba(8,127,115,.2);border-radius:14px;background:rgba(255,255,255,.75);overflow:hidden}
`;document.head.appendChild(s)}
function lockIcon(){return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>'}
function overlay(el,key){if(!el)return;el.dataset.p2pLockKey=key;el.classList.add("p2p-feature-lock-host");[...el.children].filter(c=>!c.classList.contains("p2p-feature-lock-cover")).forEach(c=>c.classList.add("p2p-feature-locked-content"));let cover=el.querySelector(":scope > .p2p-feature-lock-cover");if(!cover){cover=document.createElement("div");cover.className="p2p-feature-lock-cover";el.appendChild(cover)}cover.innerHTML='<div class="p2p-lock-card">'+lockIcon()+'<span>'+labels[key]+' locked</span><small>Unavailable until unlocked by an administrator</small></div>'}
function lockControl(el,key){if(!el)return;el.disabled=true;el.classList.add("p2p-locked-control");el.setAttribute("aria-disabled","true");el.title=labels[key]+" is locked by an administrator";if(el.tagName==="BUTTON"&&!el.querySelector(".p2p-lock-badge")){el.style.position="relative";const badge=document.createElement("span");badge.className="p2p-lock-badge";badge.innerHTML=lockIcon();el.appendChild(badge)}}
function note(parent,key){if(!parent||parent.querySelector('[data-p2p-lock-note="'+key+'"]'))return;const n=document.createElement("div");n.className="p2p-feature-lock-note";n.dataset.p2pLockNote=key;n.innerHTML=lockIcon()+'<span>'+labels[key]+' is temporarily locked.</span>';parent.insertBefore(n,parent.firstChild)}
function marketLockedCard(offers,key){if(!offers||offers.querySelector('[data-p2p-market-lock="'+key+'"]'))return;const card=document.createElement("div");card.className="p2p-market-lock-card p2p-feature-lock-host";card.dataset.p2pMarketLock=key;card.innerHTML='<div style="padding:18px;text-align:center;color:#47615e;font-size:11px;font-weight:700">Market access is restricted</div>';offers.insertBefore(card,offers.firstChild);overlay(card,key)}
function clearOverlay(el){if(!el)return;el.querySelectorAll(":scope > .p2p-feature-lock-cover").forEach(x=>x.remove());el.classList.remove("p2p-feature-lock-host");delete el.dataset.p2pLockKey;el.querySelectorAll(".p2p-feature-locked-content").forEach(x=>x.classList.remove("p2p-feature-locked-content"))}
function applyDepositLock(){const modal=document.getElementById("depositModal");if(!modal)return;const usdt=document.getElementById("depositUSDTOption")?.classList.contains("active");const key=usdt?"usdt_wallet":"ton_wallet";const address=document.getElementById("depositAddress"),qr=document.getElementById("depositQR"),copy=document.getElementById("copyDepositAddressButton");if(locked[key]){overlay(address,key);overlay(qr,key);lockControl(copy,key)}else{clearOverlay(address);clearOverlay(qr);if(copy){copy.classList.remove("p2p-locked-control");copy.removeAttribute("aria-disabled");copy.querySelectorAll(".p2p-lock-badge").forEach(x=>x.remove())}}}
function apply(){
 addStyles();
 const market=document.getElementById("offers");
 if(market&&!market.dataset.p2pLockObserver){const observer=new MutationObserver(()=>apply());observer.observe(market,{childList:true});market.dataset.p2pLockObserver="1"}
 const path=location.pathname.toLowerCase();
 if(path.endsWith("/profile.html")||path==="profile.html"){
  const usdtBalance=document.getElementById("usdtBalance")?.closest(".balance-box");
  const tonBalance=document.getElementById("tonBalance")?.closest(".balance-box");
  if(locked.usdt_wallet){overlay(usdtBalance,"usdt_wallet");lockControl(document.getElementById("depositUSDTOption"),"usdt_wallet")}
  if(locked.ton_wallet){overlay(tonBalance,"ton_wallet");lockControl(document.getElementById("depositTONOption"),"ton_wallet")}
  applyDepositLock();
  const depositModal=document.getElementById("depositModal");if(depositModal&&!depositModal.dataset.p2pLockObserver){const observer=new MutationObserver(applyDepositLock);observer.observe(depositModal,{childList:true,subtree:true,attributes:true,characterData:true});depositModal.dataset.p2pLockObserver="1"}
  if(locked.id_verification){document.querySelectorAll('button[onclick*="openVerification"],a[href*="verification=1"]').forEach(b=>lockControl(b,"id_verification"));const badgeArea=document.getElementById("profileBadges");if(badgeArea)note(badgeArea.parentElement,"id_verification")}
  if(locked.post_text){const t=document.getElementById("postContent");if(t)lockControl(t,"post_text");note(t?.closest(".create-box"),"post_text")}
 }
 if(path.endsWith("/message.html")||path==="message.html"){
  const verificationMode=new URLSearchParams(location.search).get("verification")==="1";
  if(locked.message_text){lockControl(document.getElementById("messageInput"),"message_text");lockControl(document.getElementById("sendMessageButton"),"message_text");note(document.querySelector(".input-hint")||document.getElementById("messageInput")?.parentElement,"message_text")}
  if(locked.message_photo){document.querySelectorAll('button[onclick*="photoPicker"],#photoButton,#photoInput').forEach(b=>lockControl(b,"message_photo"));note(document.querySelector(".input-hint")||document.getElementById("messageInput")?.parentElement,"message_photo")}
  if(verificationMode&&locked.id_verification){document.querySelectorAll(".input-row button,.input-row textarea,#photoInput").forEach(b=>lockControl(b,"id_verification"));note(document.querySelector(".input-hint")||document.getElementById("messageInput")?.parentElement,"id_verification")}
 }
 if(path.endsWith("/index.html")||path==="index.html"||path==="/"){
  if(locked.post_text){lockControl(document.getElementById("postContentInput"),"post_text");note(document.querySelector("#createPostModal .modal-content"),"post_text")}
  if(locked.post_photo){const type=document.getElementById("mediaType");if(type){const opt=[...type.options].find(o=>o.value==="image");if(opt){opt.disabled=true;opt.textContent="Picture · Locked"}if(type.value==="image")type.value="text";}note(document.querySelector("#createPostModal .modal-content"),"post_photo")}
 }
 if(/\/(buy|sell)[a-z]*\.html$/.test(path)||/^(buy|sell)[a-z]*\.html$/.test(path)){
  const offers=document.getElementById("offers");
  const syncMarketLock=()=>{
   let pairValue="";
   try{pairValue=typeof pair==="function"?String(pair()).toUpperCase():(typeof marketPair!=="undefined"?String(marketPair).toUpperCase():(document.querySelector(".market-tab.active")?.dataset.pair||"").toUpperCase())}catch{}
   const marketKey=pairValue.includes("TON")&&locked.ton_p2p_market?"ton_p2p_market":pairValue.includes("USDT")&&locked.usdt_p2p_market?"usdt_p2p_market":null;
   const cover=offers?.querySelector(":scope > .p2p-feature-lock-cover");
   if(marketKey&&locked[marketKey])overlay(offers,marketKey);
   else if(cover){
    cover.remove();
    delete offers.dataset.p2pLockKey;
    offers.classList.remove("p2p-feature-lock-host");
    [...offers.children].forEach(c=>c.classList.remove("p2p-feature-locked-content"));
   }
  };
  syncMarketLock();
  if(offers&&!offers.dataset.p2pLockObserver){
   offers.dataset.p2pLockObserver="1";
   const observer=new MutationObserver(syncMarketLock);
   observer.observe(offers,{childList:true});
  }
  if(!document.body.dataset.p2pLockTabsBound){
   document.body.dataset.p2pLockTabsBound="1";
   document.querySelectorAll(".market-tab,[onclick*='setMarketPair']").forEach(tab=>tab.addEventListener("click",()=>setTimeout(syncMarketLock,0)));
   document.querySelectorAll(".market-select").forEach(select=>select.addEventListener("change",()=>setTimeout(syncMarketLock,0)));
  }
 }
}
let lockStatusLoaded=false,lockStatusLoading=false;
async function load(){client=client||window.supabase?.createClient?.(URL,KEY)||null;if(!client||lockStatusLoaded||lockStatusLoading)return;lockStatusLoading=true;try{const{data:sessionData,error:sessionError}=await client.auth.getSession();if(sessionError)throw sessionError;if(!sessionData?.session)return;const{data,error}=await client.rpc("get_my_feature_access");if(error)throw error;locked={};(data||[]).forEach(x=>{if(x.locked===true)locked[String(x.feature_key)]=true});lockStatusLoaded=true;apply()}catch(e){console.warn("Feature lock status unavailable:",e?.message||e)}finally{lockStatusLoading=false}}
document.addEventListener("click",e=>{const b=e.target?.closest?.('button[onclick*="openVerification"],a[href*="verification=1"]');if(b&&locked.id_verification){e.preventDefault();e.stopImmediatePropagation();return}});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load,{once:true});else load();
window.addEventListener("p2p:supabase-ready",load);
window.addEventListener("load",()=>{if(!Object.keys(locked).length)load()},{once:true});
})();
