(function(){
"use strict";
const SUPABASE_URL="https://mbsvuwrgigqfporxwpfr.supabase.co";
const SUPABASE_KEY="sb_publishable_iclqtQHDwK5IEve0cNjrgQ_CdUDCuBa";
let state={usdt_balance:false,usdt_address:false,usdt_market:false,ton_balance:false,ton_address:false,ton_market:false};
const $=id=>document.getElementById(id);
function style(){
 if(document.getElementById("assetLockVisibilityStyle"))return;
 const s=document.createElement("style");s.id="assetLockVisibilityStyle";s.textContent=`
 .asset-lock-wrap{position:relative!important;overflow:hidden!important;isolation:isolate}
 .asset-lock-overlay{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px;background:radial-gradient(circle at 50% 0%,rgba(20,184,166,.30),transparent 48%),linear-gradient(145deg,rgba(3,15,31,.94),rgba(5,48,61,.90) 55%,rgba(3,24,43,.96));backdrop-filter:blur(18px) saturate(165%);-webkit-backdrop-filter:blur(18px) saturate(165%);border:1px solid rgba(111,231,213,.48);border-radius:inherit;color:#f4fffd;font:750 10px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.12em;text-align:center;text-shadow:0 2px 12px rgba(0,0,0,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}
 .asset-lock-overlay .asset-lock-symbol{width:42px;height:42px;display:grid;place-items:center;border:1px solid rgba(147,231,218,.55);border-radius:13px;background:linear-gradient(145deg,rgba(9,127,115,.42),rgba(7,40,58,.78));color:#a8f1e5}
 .asset-lock-overlay .asset-lock-heading{font-size:11px;font-weight:900;letter-spacing:.13em;color:#b9fff0}
 .asset-lock-overlay .asset-lock-detail{max-width:230px;color:rgba(240,252,250,.90);font-size:10px;font-weight:600;letter-spacing:.025em;line-height:1.55}
 .asset-address-lock{min-height:112px!important;display:flex!important;align-items:center;justify-content:center;overflow:hidden!important}
 .asset-address-lock .asset-lock-overlay{position:absolute;inset:0;min-height:100%;border:0;border-radius:inherit}
 .asset-address-lock .asset-lock-heading{display:block}
 .asset-address-lock .asset-lock-detail{display:block}
 .asset-transfer-lock{position:relative!important;overflow:hidden!important;isolation:isolate}
 .asset-transfer-lock-screen{position:absolute;inset:0;z-index:80;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:18px;border:1px solid rgba(111,231,213,.5);border-radius:inherit;background:radial-gradient(circle at 50% 0%,rgba(20,184,166,.28),transparent 48%),linear-gradient(145deg,rgba(3,15,31,.96),rgba(5,48,61,.94) 55%,rgba(3,24,43,.97));backdrop-filter:blur(17px) saturate(160%);-webkit-backdrop-filter:blur(17px) saturate(160%);color:#f4fffd;text-align:center}
 .asset-transfer-lock-screen .asset-lock-symbol{width:48px;height:48px;display:grid;place-items:center;border:1px solid rgba(147,231,218,.55);border-radius:14px;background:linear-gradient(145deg,rgba(9,127,115,.42),rgba(7,40,58,.78));color:#a8f1e5}
 .asset-transfer-lock-screen strong{font-size:12px;font-weight:900;letter-spacing:.13em;color:#b9fff0}
 .asset-transfer-lock-screen small{font-size:11px;font-weight:650;color:rgba(240,252,250,.92)}
 .asset-transfer-lock-screen .asset-lock-level{margin-top:4px;padding:9px 14px;border:1px solid rgba(255,213,102,.78);border-radius:999px;background:linear-gradient(110deg,rgba(119,78,8,.55),rgba(8,127,115,.4));color:#ffe49a;font-size:12px;font-weight:950;letter-spacing:.1em}
 .asset-transfer-lock-back{margin-top:8px;min-width:132px;padding:10px 18px;border:1px solid rgba(168,241,229,.55);border-radius:11px;background:linear-gradient(135deg,#087f73,#064e46);color:#fff;font:800 12px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.04em;box-shadow:0 7px 18px rgba(0,0,0,.25);cursor:pointer}
 .asset-transfer-lock-back:active{transform:translateY(1px);filter:brightness(.94)}
 .asset-market-lock-screen{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:18px;background:radial-gradient(ellipse at 50% 15%,rgba(8,127,115,.24),transparent 58%),linear-gradient(135deg,rgba(2,12,27,.72),rgba(3,35,49,.68));backdrop-filter:blur(16px) saturate(145%);-webkit-backdrop-filter:blur(16px) saturate(145%);border:1px solid rgba(161,222,216,.32);border-radius:16px;color:#f5fffe;text-align:center;pointer-events:auto}
 .asset-market-lock-card{position:relative;overflow:hidden;width:min(100%,390px);padding:24px 22px 22px;border:1px solid rgba(163,229,219,.48);border-radius:20px;background:radial-gradient(circle at 50% 0%,rgba(20,184,166,.22),transparent 42%),linear-gradient(145deg,rgba(3,18,36,.98),rgba(4,55,61,.97) 58%,rgba(3,23,42,.99));box-shadow:0 28px 76px rgba(0,0,0,.52),inset 0 1px 0 rgba(255,255,255,.16)}
 .asset-market-lock-card:before{content:"";position:absolute;inset:0 0 auto;height:2px;background:linear-gradient(90deg,transparent,#79e0d0,#b7f5e9,transparent)}
 .asset-market-lock-symbol{width:60px;height:60px;display:grid;place-items:center;margin:0 auto 14px;border:1px solid rgba(146,233,220,.48);border-radius:16px;background:linear-gradient(145deg,rgba(8,127,115,.48),rgba(5,35,52,.92));color:#a8f1e5}
 .asset-market-lock-eyebrow{margin-bottom:7px;color:#9be7db;font:800 9px/1.4 system-ui,sans-serif;letter-spacing:.19em;text-transform:uppercase}
 .asset-market-lock-title{font:900 15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.08em;color:#fff}
 .asset-market-lock-copy{margin:9px auto 0;max-width:300px;color:rgba(234,249,248,.88);font:550 12px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
 .asset-market-lock-level{display:inline-flex;align-items:center;gap:7px;margin-top:17px;padding:10px 16px;border:1px solid rgba(255,213,102,.78);border-radius:999px;background:linear-gradient(110deg,rgba(119,78,8,.55),rgba(8,127,115,.40));color:#ffe49a;font:950 14px/1 system-ui,sans-serif;letter-spacing:.10em;text-shadow:0 1px 10px rgba(255,190,55,.25);box-shadow:0 0 0 3px rgba(255,213,102,.10),0 8px 24px rgba(0,0,0,.22)}
 .asset-market-lock-level:before{content:"";width:6px;height:6px;border-radius:50%;background:#78e4d2;box-shadow:0 0 10px #78e4d2}
 `;document.head.appendChild(s);
}
function lockElement(el,label){
 if(!el||el.dataset.assetLockApplied==="1")return;
 el.dataset.assetLockApplied="1";el.classList.add("asset-lock-wrap");
 const overlay=document.createElement("div");overlay.className="asset-lock-overlay";overlay.innerHTML='<span class="asset-lock-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10V7a7 7 0 0 1 14 0v3"/><rect x="3.5" y="10" width="17" height="11" rx="2.5"/><path d="M12 14v3"/></svg></span><span class="asset-lock-heading">ACCESS LIMITED</span><span class="asset-lock-detail">Level 7 required</span>';el.appendChild(overlay);
 el.querySelectorAll("button").forEach(b=>{b.disabled=true;b.setAttribute("aria-disabled","true")});
}
function clearLock(el){
 if(!el)return;el.querySelectorAll(":scope > .asset-lock-overlay").forEach(x=>x.remove());
 el.classList.remove("asset-lock-wrap");delete el.dataset.assetLockApplied;
}
function applyProfile(){
 const ub=$("usdtBalance"),tb=$("tonBalance");
 if(state.usdt_balance&&ub)lockElement(ub.parentElement,"USDT BALANCE");else if(ub)clearLock(ub.parentElement);
 if(state.ton_balance&&tb)lockElement(tb.parentElement,"TON BALANCE");else if(tb)clearLock(tb.parentElement);
 const address=$("depositAddress"),qr=$("depositQR"),copy=$("copyDepositAddressButton");
 const currency=String(window.currentDepositCurrency||$("depositNetworkLabel")?.textContent||"TON").toUpperCase();
 const asset=currency.includes("USDT")?"usdt":"ton",key=asset+"_address";
 const addressLocked=state.usdt_address===true||state.ton_address===true||state.usdt_balance===true||state.ton_balance===true;
 if(address){
  if(addressLocked){
   let overlay=address.querySelector(":scope > .asset-lock-overlay");
   if(!overlay){
    address.textContent="";
    address.setAttribute("aria-hidden","true");
    address.classList.add("asset-address-lock");
    lockElement(address,asset.toUpperCase()+" ADDRESS");
    overlay=address.querySelector(":scope > .asset-lock-overlay");
   }
   if(overlay)overlay.innerHTML='<span class="asset-lock-symbol" aria-hidden="true">🔒</span><span class="asset-lock-heading">ACCESS LIMITED</span><span class="asset-lock-detail">LEVEL 7 REQUIRED</span>';
   if(qr){qr.replaceChildren();qr.hidden=true}
   if(copy){copy.disabled=true;copy.hidden=true;copy.setAttribute("aria-disabled","true")}
  }else{
   clearLock(address);
   address.classList.remove("asset-address-lock");
   address.removeAttribute("aria-hidden");
   if(qr)qr.hidden=false;
   if(copy){copy.hidden=false;copy.disabled=false;copy.removeAttribute("aria-disabled")}
  }
 }
 applyTransferLock();
}
function activeMarketAsset(){
 const active=document.querySelector(".market-tab.active");
 const pair=String(active?.dataset.pair||document.querySelector("#marketPair")?.value||"").toUpperCase();
 if(pair){const base=pair.split("_")[0];if(base==="TON"||base==="USDT")return base}
 try{if(typeof window.currency==="function"){const value=String(window.currency()).toUpperCase();if(value==="TON"||value==="USDT")return value}}catch{}
 return "USDT";
}
function applyTransferLock(){
 const modal=$("transferModal"),box=modal?.querySelector(".modal-box");
 if(!box)return;
 const asset=String($("transferTitle")?.textContent||"USDT").toUpperCase().includes("TON")?"ton":"usdt";
 const locked=state[asset+"_balance"]===true;
 let screen=$("assetTransferLockScreen");
 if(locked){
  box.classList.add("asset-transfer-lock");
  box.querySelectorAll("input,select,textarea,button").forEach(el=>{if(!el.closest("#assetTransferLockScreen")){el.disabled=true;el.setAttribute("data-asset-transfer-disabled","true")}});
  if(!screen){
   screen=document.createElement("div");screen.id="assetTransferLockScreen";screen.className="asset-transfer-lock-screen";
   screen.innerHTML='<span class="asset-lock-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10V7a7 7 0 0 1 14 0v3"/><rect x="3.5" y="10" width="17" height="11" rx="2.5"/><path d="M12 14v3"/></svg></span><strong>ACCESS LIMITED</strong><small>Wallet address and transfers are locked.</small><span class="asset-lock-level">LEVEL 7 REQUIRED</span><button type="button" class="asset-transfer-lock-back">← Back to Wallet</button>';
   const backButton=screen.querySelector(".asset-transfer-lock-back");
   backButton.disabled=false;
   backButton.removeAttribute("data-asset-transfer-disabled");
   backButton.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();const modal=$("transferModal");if(modal)modal.classList.remove("show")});
   box.appendChild(screen);
  }
 }else{
  if(screen)screen.remove();
  box.classList.remove("asset-transfer-lock");
  box.querySelectorAll("[data-asset-transfer-disabled]").forEach(el=>{el.disabled=false;el.removeAttribute("data-asset-transfer-disabled")});
 }
}
function applyMarket(){
 const asset=activeMarketAsset(),key=asset==="TON"?"ton_market":asset==="USDT"?"usdt_market":null;
 const offers=$("offers")||document.querySelector(".offer-list");if(!offers)return;
 const locked=!!(key&&state[key]);
 let screen=$("assetMarketLockScreen");
 if(locked){
  offers.style.position="relative";
  offers.querySelectorAll(":scope > *:not(#assetMarketLockScreen)").forEach(el=>{
   el.style.filter="blur(2px) saturate(.72) brightness(.62)";
   el.style.pointerEvents="none";
   el.style.userSelect="none";
  });
  offers.querySelectorAll("button").forEach(b=>{b.disabled=true;b.setAttribute("data-asset-lock-disabled","true")});
  if(!screen){
   screen=document.createElement("div");screen.id="assetMarketLockScreen";screen.className="asset-market-lock-screen";
   screen.innerHTML='<div class="asset-market-lock-card"><span class="asset-market-lock-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="29" height="29" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10V7a7 7 0 0 1 14 0v3"/><rect x="3.5" y="10" width="17" height="11" rx="2.5"/><path d="M12 14v3"/></svg></span><div class="asset-market-lock-eyebrow">P2P SOCIAL · ACCESS</div><div class="asset-market-lock-title">'+asset+' MARKET RESTRICTED</div><div class="asset-market-lock-copy">Reach Level 7 to unlock this market.</div><div class="asset-market-lock-level">LEVEL 7 REQUIRED</div></div>';
   offers.appendChild(screen);
  }else{
   const title=screen.querySelector(".asset-market-lock-title");if(title)title.textContent=asset+" P2P MARKET RESTRICTED";
  }
  ["tradeSubmitButton","tradeConfirmOk","createOrderButton"].forEach(id=>{const b=$(id);if(b){b.disabled=true;b.setAttribute("data-asset-lock-disabled","true")}});
 }else{
  if(screen)screen.remove();
  offers.querySelectorAll(":scope > *").forEach(el=>{el.style.filter="";el.style.pointerEvents="";el.style.userSelect=""});
  offers.querySelectorAll("button[data-asset-lock-disabled]").forEach(b=>{b.disabled=false;b.removeAttribute("data-asset-lock-disabled")});
  ["tradeSubmitButton","tradeConfirmOk","createOrderButton"].forEach(id=>{const b=$(id);if(b&&b.hasAttribute("data-asset-lock-disabled")){b.disabled=false;b.removeAttribute("data-asset-lock-disabled")}});
 }
 applyProfileOrderLock();
}

function profileOrderAsset(){
 const value=String($("orderCurrency")?.value||$("orderModalType")?.textContent||"USDT").toUpperCase();
 return value.includes("TON")?"TON":"USDT";
}
function applyProfileOrderLock(){
 const button=$("submitOrderButton");if(!button)return;
 const asset=profileOrderAsset(),locked=state[asset.toLowerCase()+"_market"]===true;
 button.disabled=false;
 delete button.dataset.assetLockDisabled;
 button.removeAttribute("aria-disabled");
 if(locked){
  button.title=asset+" P2P Market is locked by an administrator. Click Create Sell Order to see why it cannot be submitted.";
 }else{
  button.removeAttribute("title");
 }
}
async function refresh(){
 try{
  const r=await fetch(SUPABASE_URL+"/rest/v1/admin_asset_access_locks?id=eq.true&select=usdt_balance,usdt_address,usdt_market,ton_balance,ton_address,ton_market",{headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,Accept:"application/json"},cache:"no-store"});
  if(!r.ok)throw new Error("Asset lock status unavailable");
  const rows=await r.json();if(!Array.isArray(rows)||!rows[0])return;
  state={...state,...rows[0]};style();applyProfile();applyMarket();applyProfileOrderLock();
 }catch(e){console.warn("P2P Social asset lock status could not be refreshed:",e)}
}
document.addEventListener("DOMContentLoaded",()=>{
 refresh();setInterval(refresh,15000);
 const transferModal=$("transferModal");
 if(transferModal&&window.MutationObserver){const transferObserver=new MutationObserver(()=>{if(transferModal.classList.contains("show"))applyTransferLock()});transferObserver.observe(transferModal,{attributes:true,attributeFilter:["class"]});}
 const offers=$("offers")||document.querySelector(".offer-list");
 if(offers&&window.MutationObserver){
  const observer=new MutationObserver(()=>applyMarket());
  observer.observe(offers,{childList:true});
 }
 document.addEventListener("click",e=>{
  if(e.target.closest(".market-tab"))setTimeout(applyMarket,0);
  if(e.target.closest(".create-order-button"))setTimeout(applyProfileOrderLock,0);
  const asset=activeMarketAsset();
  if(e.target.closest("#transferSubmitButton")&&state[(String($("transferTitle")?.textContent||"USDT").toLowerCase().includes("ton")?"ton":"usdt")+"_balance"]===true){e.preventDefault();e.stopImmediatePropagation();applyTransferLock();return}
  if(e.target.closest("#tradeSubmitButton,#tradeConfirmOk,#createOrderButton,.offer-trade")&&state[asset.toLowerCase()+"_market"]===true){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 document.addEventListener("change",e=>{if(e.target?.id==="orderCurrency")applyProfileOrderLock()});
});
window.addEventListener("load",()=>{refresh();setTimeout(applyProfile,500);setTimeout(applyMarket,500);setTimeout(applyMarket,1800)});
window.P2PAssetLocks={refresh,get state(){return {...state}},isBalanceLocked(currency){return state[String(currency||"USDT").toLowerCase()+"_balance"]===true}};
})();