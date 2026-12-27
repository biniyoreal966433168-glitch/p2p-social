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
 .asset-lock-overlay{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;background:linear-gradient(135deg,rgba(3,22,35,.88),rgba(4,58,62,.82) 55%,rgba(5,35,54,.90));backdrop-filter:blur(13px) saturate(125%);-webkit-backdrop-filter:blur(13px) saturate(125%);border:1px solid rgba(139,224,213,.36);border-radius:inherit;color:#f4fffd;font:750 10px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.12em;text-align:center;text-shadow:0 2px 12px rgba(0,0,0,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}
 .asset-lock-overlay .asset-lock-symbol{width:35px;height:35px;display:grid;place-items:center;border:1px solid rgba(147,231,218,.42);border-radius:11px;background:linear-gradient(145deg,rgba(9,127,115,.42),rgba(7,40,58,.78));color:#a8f1e5}
 .asset-lock-overlay .asset-lock-heading{font-size:10px;font-weight:850;letter-spacing:.14em}
 .asset-lock-overlay .asset-lock-detail{max-width:230px;color:rgba(230,249,247,.82);font-size:9px;font-weight:550;letter-spacing:.025em;line-height:1.55}
 .asset-market-lock-screen{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:18px;background:linear-gradient(135deg,rgba(2,15,28,.54),rgba(3,50,55,.48));backdrop-filter:blur(8px) saturate(80%);-webkit-backdrop-filter:blur(8px) saturate(80%);border:1px solid rgba(161,222,216,.24);border-radius:16px;color:#f5fffe;text-align:center;pointer-events:auto}
 .asset-market-lock-card{position:relative;overflow:hidden;width:min(100%,390px);padding:25px 24px 22px;border:1px solid rgba(163,229,219,.36);border-radius:18px;background:linear-gradient(145deg,rgba(4,28,43,.97),rgba(5,69,68,.94) 58%,rgba(3,31,48,.97));box-shadow:0 22px 60px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.13)}
 .asset-market-lock-card:before{content:"";position:absolute;inset:0 0 auto;height:2px;background:linear-gradient(90deg,transparent,#79e0d0,#b7f5e9,transparent)}
 .asset-market-lock-symbol{width:54px;height:54px;display:grid;place-items:center;margin:0 auto 14px;border:1px solid rgba(146,233,220,.48);border-radius:16px;background:linear-gradient(145deg,rgba(8,127,115,.48),rgba(5,35,52,.92));color:#a8f1e5}
 .asset-market-lock-eyebrow{margin-bottom:7px;color:#9be7db;font:800 9px/1.4 system-ui,sans-serif;letter-spacing:.19em;text-transform:uppercase}
 .asset-market-lock-title{font:850 14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.08em;color:#fff}
 .asset-market-lock-copy{margin:10px auto 0;max-width:310px;color:rgba(234,249,248,.82);font:500 12px/1.75 system-ui,-apple-system,"Segoe UI",sans-serif}
 .asset-market-lock-level{display:inline-flex;align-items:center;gap:7px;margin-top:16px;padding:7px 11px;border:1px solid rgba(139,224,213,.32);border-radius:999px;background:rgba(7,127,115,.20);color:#c4fff3;font:800 9px/1 system-ui,sans-serif;letter-spacing:.12em}
 .asset-market-lock-level:before{content:"";width:6px;height:6px;border-radius:50%;background:#78e4d2;box-shadow:0 0 10px #78e4d2}
 `;document.head.appendChild(s);
}
function lockElement(el,label){
 if(!el||el.dataset.assetLockApplied==="1")return;
 el.dataset.assetLockApplied="1";el.classList.add("asset-lock-wrap");
 const overlay=document.createElement("div");overlay.className="asset-lock-overlay";overlay.innerHTML='<span class="asset-lock-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10V7a7 7 0 0 1 14 0v3"/><rect x="3.5" y="10" width="17" height="11" rx="2.5"/><path d="M12 14v3"/></svg></span><span class="asset-lock-heading">RESTRICTED SERVICE</span><span class="asset-lock-detail">Access is reserved for eligible members at Level 7 and above.</span>';el.appendChild(overlay);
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
 const address=$("depositAddress");
 const currency=String(window.currentDepositCurrency||$("depositNetworkLabel")?.textContent||"TON").toUpperCase();
 const key=currency.includes("USDT")?"usdt_address":"ton_address";
 if(state[key]&&address){
  const box=address.parentElement;lockElement(box,currency.includes("USDT")?"USDT ADDRESS":"TON ADDRESS");
  const copy=$("copyDepositAddressButton");if(copy)copy.disabled=true;
 }else if(address){clearLock(address.parentElement);const copy=$("copyDepositAddressButton");if(copy)copy.disabled=false}
}
function activeMarketAsset(){
 const active=document.querySelector(".market-tab.active");
 const pair=String(active?.dataset.pair||document.querySelector("#marketPair")?.value||"").toUpperCase();
 if(pair){const base=pair.split("_")[0];if(base==="TON"||base==="USDT")return base}
 try{if(typeof window.currency==="function"){const value=String(window.currency()).toUpperCase();if(value==="TON"||value==="USDT")return value}}catch{}
 return "USDT";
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
   screen.innerHTML='<div class="asset-market-lock-card"><span class="asset-market-lock-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="29" height="29" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10V7a7 7 0 0 1 14 0v3"/><rect x="3.5" y="10" width="17" height="11" rx="2.5"/><path d="M12 14v3"/></svg></span><div class="asset-market-lock-eyebrow">P2P SOCIAL · ACCESS CONTROL</div><div class="asset-market-lock-title">'+asset+' P2P MARKET RESTRICTED</div><div class="asset-market-lock-copy">Trading access to this market has been temporarily limited by the platform administrator. Eligibility is reserved for members who have reached Level 7 or higher. For assistance, please contact P2P Social Support.</div><div class="asset-market-lock-level">MEMBER ELIGIBILITY · LEVEL 7+</div></div>';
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
 const offers=$("offers")||document.querySelector(".offer-list");
 if(offers&&window.MutationObserver){
  const observer=new MutationObserver(()=>applyMarket());
  observer.observe(offers,{childList:true});
 }
 document.addEventListener("click",e=>{
  if(e.target.closest(".market-tab"))setTimeout(applyMarket,0);
  if(e.target.closest(".create-order-button"))setTimeout(applyProfileOrderLock,0);
  const asset=activeMarketAsset();
  if(e.target.closest("#tradeSubmitButton,#tradeConfirmOk,#createOrderButton,.offer-trade")&&state[asset.toLowerCase()+"_market"]===true){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 document.addEventListener("change",e=>{if(e.target?.id==="orderCurrency")applyProfileOrderLock()});
});
window.addEventListener("load",()=>{refresh();setTimeout(applyProfile,500);setTimeout(applyMarket,500);setTimeout(applyMarket,1800)});
window.P2PAssetLocks={refresh,get state(){return {...state}}};
})();