(function(){
"use strict";
const SUPABASE_URL="https://mbsvuwrgigqfporxwpfr.supabase.co";
const SUPABASE_KEY="sb_publishable_iclqtQHDwK5IEve0cNjrgQ_CdUDCuBa";
let state={usdt_balance:false,usdt_address:false,usdt_market:false,ton_balance:false,ton_address:false,ton_market:false};
const $=id=>document.getElementById(id);
function style(){
 if(document.getElementById("assetLockVisibilityStyle"))return;
 const s=document.createElement("style");s.id="assetLockVisibilityStyle";s.textContent=`
 .asset-locked-blur{position:relative!important;filter:blur(5px)!important;user-select:none!important;pointer-events:none!important}
 .asset-lock-overlay{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;gap:8px;background:rgba(12,24,29,.22);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);border:1px solid rgba(255,255,255,.25);border-radius:inherit;color:#fff;font:800 12px Arial,sans-serif;letter-spacing:.08em;text-shadow:0 1px 4px #000}
 .asset-lock-wrap{position:relative!important;overflow:hidden!important}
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
 try{if(typeof window.currency==="function")return String(window.currency()).toUpperCase()}catch{}
 const active=document.querySelector(".market-tab.active");
 return String(active?.dataset.pair||"").split("_")[0].toUpperCase();
}
function applyMarket(){
 const asset=activeMarketAsset(),key=asset==="TON"?"ton_market":asset==="USDT"?"usdt_market":null;
 const offers=$("offers");if(!offers)return;
 const bannerId="assetMarketLockBanner";let banner=$(bannerId);
 if(key&&state[key]){
  if(!banner){banner=document.createElement("div");banner.id=bannerId;banner.className="asset-lock-banner";banner.innerHTML="<b>🔒 "+asset+" P2P MARKET · LOCKED</b>This market is temporarily unavailable. Trading will resume when access is restored.";offers.parentElement.insertBefore(banner,offers)}
  offers.classList.add("asset-locked-blur");
  offers.querySelectorAll("button").forEach(b=>{b.disabled=true;b.setAttribute("aria-disabled","true")});
  ["tradeSubmitButton","tradeConfirmOk","createOrderButton","submitOrderButton"].forEach(id=>{const b=$(id);if(b){b.disabled=true;b.setAttribute("aria-disabled","true")}});
 }else{
  if(banner)banner.remove();offers.classList.remove("asset-locked-blur");
  offers.querySelectorAll("button[aria-disabled=true]").forEach(b=>{b.disabled=false;b.removeAttribute("aria-disabled")});
  ["tradeSubmitButton","tradeConfirmOk","createOrderButton","submitOrderButton"].forEach(id=>{const b=$(id);if(b&&b.getAttribute("aria-disabled")==="true"){b.disabled=false;b.removeAttribute("aria-disabled")}});
 }
}
async function refresh(){
 try{
  const r=await fetch(SUPABASE_URL+"/rest/v1/admin_asset_access_locks?id=eq.true&select=usdt_balance,usdt_address,usdt_market,ton_balance,ton_address,ton_market",{headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,Accept:"application/json"},cache:"no-store"});
  if(!r.ok)throw new Error("Asset lock status unavailable");
  const rows=await r.json();if(!Array.isArray(rows)||!rows[0])return;
  state={...state,...rows[0]};style();applyProfile();applyMarket();
 }catch(e){console.warn("P2P Social asset lock status could not be refreshed:",e)}
}
document.addEventListener("DOMContentLoaded",()=>{refresh();setInterval(refresh,30000);document.addEventListener("click",e=>{if(e.target.closest(".market-tab"))setTimeout(applyMarket,0)})});
window.addEventListener("load",()=>{refresh();setTimeout(applyProfile,500);setTimeout(applyMarket,500)});
window.P2PAssetLocks={refresh,get state(){return {...state}}};
})();