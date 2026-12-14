(function(){
"use strict";
const SUPABASE_URL="https://mbsvuwrgigqfporxwpfr.supabase.co";
const SUPABASE_KEY="sb_publishable_iclqtQHDwK5IEve0cNjrgQ_CdUDCuBa";
let state={usdt_balance:false,usdt_address:false,usdt_market:false,ton_balance:false,ton_address:false,ton_market:false};
const $=id=>document.getElementById(id);
function style(){
 if(document.getElementById("assetLockVisibilityStyle"))return;
 const s=document.createElement("style");s.id="assetLockVisibilityStyle";s.textContent=`
 .asset-lock-overlay{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;gap:8px;background:rgba(12,24,29,.32);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);border:1px solid rgba(255,255,255,.25);border-radius:inherit;color:#fff;font:800 12px Arial,sans-serif;letter-spacing:.08em;text-shadow:0 1px 4px #000}
 .asset-lock-wrap{position:relative!important;overflow:hidden!important}
 .asset-market-lock-screen{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:22px;background:rgba(9,20,25,.24);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);border:1px solid rgba(255,255,255,.24);border-radius:16px;color:#fff;text-align:center;pointer-events:auto}
 .asset-market-lock-card{max-width:340px;padding:22px 26px;border:1px solid rgba(255,255,255,.28);border-radius:16px;background:rgba(15,29,35,.82);box-shadow:0 14px 44px rgba(0,0,0,.22)}
 .asset-market-lock-icon{display:block;font-size:30px;line-height:1.2;margin-bottom:9px}
 .asset-market-lock-title{font:800 13px/1.4 Arial,sans-serif;letter-spacing:.09em}
 .asset-market-lock-copy{margin-top:7px;color:rgba(255,255,255,.82);font:500 12px/1.6 Arial,sans-serif}
 .asset-lock-banner{margin:10px 0;padding:13px 15px;border:1px solid rgba(180,35,24,.22);border-radius:12px;background:rgba(255,245,244,.94);color:#8f211b;font:700 12px/1.5 Arial,sans-serif;text-align:center}
 .asset-lock-banner b{display:block;font-size:13px;letter-spacing:.06em}
 `;document.head.appendChild(s);
}
function lockElement(el,label){
 if(!el||el.dataset.assetLockApplied==="1")return;
 el.dataset.assetLockApplied="1";el.classList.add("asset-lock-wrap");
 const overlay=document.createElement("div");overlay.className="asset-lock-overlay";overlay.textContent="🔒 LOCKED · "+label;el.appendChild(overlay);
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
   el.style.filter="blur(5px)";
   el.style.pointerEvents="none";
   el.style.userSelect="none";
  });
  offers.querySelectorAll("button").forEach(b=>{b.disabled=true;b.setAttribute("data-asset-lock-disabled","true")});
  if(!screen){
   screen=document.createElement("div");screen.id="assetMarketLockScreen";screen.className="asset-market-lock-screen";
   screen.innerHTML='<div class="asset-market-lock-card"><span class="asset-market-lock-icon" aria-hidden="true">🔒</span><div class="asset-market-lock-title">'+asset+' P2P MARKET · LOCKED</div><div class="asset-market-lock-copy">Trading in this market is temporarily unavailable. Access will return when the administrator unlocks this market.</div></div>';
   offers.appendChild(screen);
  }else{
   const title=screen.querySelector(".asset-market-lock-title");if(title)title.textContent=asset+" P2P MARKET · LOCKED";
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
 if(locked){
  button.disabled=true;
  button.dataset.assetLockDisabled="1";
  button.textContent=asset+" P2P Market Locked";
  button.title=asset+" P2P Market is locked by an administrator.";
  button.setAttribute("aria-disabled","true");
 }else if(button.dataset.assetLockDisabled==="1"){
  button.disabled=false;
  delete button.dataset.assetLockDisabled;
  button.removeAttribute("aria-disabled");
  button.removeAttribute("title");
  const type=String($("orderModalType")?.textContent||"").toUpperCase();
  button.textContent=type.includes("SELL")?"Create Sell Order":"Create Buy Order";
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