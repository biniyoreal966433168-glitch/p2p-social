/* P2P Social theme preferences: nine colorful app themes and independent chat themes. */
(()=>{"use strict";
const appThemes=[
{id:"current",label:"🌐 Current — Cyan HUD",bg:'url("/assets/cyan-hud-background.svg") center/cover fixed'},
{id:"ocean",label:"🌊 Ocean Blue",bg:"radial-gradient(ellipse at 20% 15%,#48d8e8aa,transparent 42%),linear-gradient(135deg,#075985,#0e7490 48%,#164e63)"},
{id:"emerald",label:"🌿 Emerald Garden",bg:"radial-gradient(circle at 80% 18%,#a7f3d055,transparent 34%),linear-gradient(135deg,#064e3b,#047857 55%,#14532d)"},
{id:"aurora",label:"✨ Aurora Glass",bg:"radial-gradient(ellipse at 15% 20%,#34d399aa,transparent 38%),radial-gradient(ellipse at 85% 65%,#818cf8aa,transparent 42%),linear-gradient(145deg,#164e63,#155e75 55%,#312e81)"},
{id:"royal",label:"💎 Royal Violet",bg:"radial-gradient(ellipse at 50% 10%,#c4b5fd88,transparent 42%),linear-gradient(135deg,#4c1d95,#6d28d9 55%,#312e81)"},
{id:"sunset",label:"🌅 Sunset Coral",bg:"radial-gradient(ellipse at 70% 15%,#fde68a99,transparent 38%),linear-gradient(140deg,#9a3412,#ea580c 52%,#be123c)"},
{id:"rose",label:"🌸 Rose Quartz",bg:"radial-gradient(ellipse at 20% 15%,#fbcfe8aa,transparent 40%),linear-gradient(135deg,#9d174d,#db2777 55%,#7e22ce)"},
{id:"gold",label:"👑 Golden Luxe",bg:"radial-gradient(ellipse at 50% 10%,#fde68a99,transparent 40%),linear-gradient(135deg,#854d0e,#ca8a04 55%,#92400e)"},
{id:"christmas",label:"🎅 Christmas Celebration",bg:"radial-gradient(circle at 12% 18%,#fff7d6 0 2px,transparent 4px),radial-gradient(circle at 82% 27%,#fff7d6 0 2px,transparent 4px),radial-gradient(circle at 45% 78%,#fff7d6 0 2px,transparent 4px),radial-gradient(ellipse at 50% 0%,#22c55e99,transparent 55%),linear-gradient(135deg,#991b1b,#166534 55%,#14532d)"}
];
const chatThemes=[
{id:"chat-current",label:"🌐 Current — Cyan HUD",bg:'url("/assets/cyan-hud-background.svg") center/cover fixed'},
{id:"chat-ocean",label:"🌊 Ocean Blue",bg:"linear-gradient(135deg,#0e7490,#164e63)"},
{id:"chat-emerald",label:"🌿 Emerald Garden",bg:"linear-gradient(135deg,#047857,#14532d)"},
{id:"chat-aurora",label:"✨ Aurora Glass",bg:"radial-gradient(ellipse at 20% 20%,#34d39988,transparent 45%),linear-gradient(135deg,#155e75,#312e81)"},
{id:"chat-royal",label:"💎 Royal Violet",bg:"linear-gradient(135deg,#6d28d9,#312e81)"},
{id:"chat-sunset",label:"🌅 Sunset Coral",bg:"linear-gradient(135deg,#ea580c,#be123c)"},
{id:"chat-rose",label:"🌸 Rose Quartz",bg:"linear-gradient(135deg,#db2777,#7e22ce)"},
{id:"chat-gold",label:"👑 Golden Luxe",bg:"linear-gradient(135deg,#ca8a04,#92400e)"},
{id:"chat-christmas",label:"🎅 Christmas Celebration",bg:"radial-gradient(circle at 18% 20%,#fff7d6 0 2px,transparent 4px),radial-gradient(circle at 78% 70%,#fff7d6 0 2px,transparent 4px),linear-gradient(135deg,#991b1b,#166534)"}
];
const get=(k,d)=>{try{return localStorage.getItem(k)||d}catch(_){return d}};
function applyApp(id){const t=appThemes.find(x=>x.id===id)||appThemes[0];try{localStorage.setItem("p2p-app-theme",t.id)}catch(_){}let layer=document.getElementById("p2pGlobalEarthBackdrop");if(layer){layer.style.setProperty("background",t.bg,"important")}else{document.body.style.setProperty("background",t.bg,"important")}document.documentElement.dataset.p2pTheme=t.id;}
function applyChat(id){const t=chatThemes.find(x=>x.id===id)||chatThemes[0];try{localStorage.setItem("p2p-chat-theme",t.id)}catch(_){}const screen=document.getElementById("chatScreen");if(screen){screen.style.setProperty("background",t.bg,"important");screen.style.setProperty("background-size","cover","important");screen.style.setProperty("background-attachment","fixed","important")}const list=document.getElementById("messagesContainer");if(list)list.style.setProperty("background","transparent","important");document.documentElement.dataset.p2pChatTheme=t.id;}
function openPicker(kind){const isChat=kind==="chat",items=isChat?chatThemes:appThemes;document.getElementById("p2pThemePicker")?.remove();const overlay=document.createElement("div");overlay.id="p2pThemePicker";overlay.style.cssText="position:fixed;inset:0;z-index:999999;background:#062337b8;backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:16px";const panel=document.createElement("section");panel.style.cssText="width:min(100%,430px);max-height:84vh;overflow:auto;background:#f5fbff;color:#123047;border:1px solid #b8e7f4;border-radius:20px;padding:18px;box-shadow:0 22px 65px #001a2b88";const h=document.createElement("h2");h.textContent=isChat?"Message background":"App background";h.style.cssText="font:800 19px Arial;margin:0 0 5px";panel.append(h);const p=document.createElement("p");p.textContent="Choose one of nine colorful designs. Your choice is saved on this device.";p.style.cssText="font:12px Arial;color:#526b7c;margin:0 0 12px";panel.append(p);items.forEach(t=>{const b=document.createElement("button");b.type="button";b.textContent=t.label;b.style.cssText="display:flex;align-items:center;width:100%;min-height:46px;margin:7px 0;padding:11px 13px;border:1px solid #c9dce8;border-radius:12px;background:linear-gradient(110deg,#fff,#eaf6fb);color:#123047;text-align:left;font:700 13px Arial;cursor:pointer";b.addEventListener("click",()=>{isChat?applyChat(t.id):applyApp(t.id);overlay.remove()});panel.append(b)});const close=document.createElement("button");close.textContent="Close";close.style.cssText="width:100%;padding:12px;margin-top:7px;border:0;border-radius:11px;background:#087f73;color:white;font-weight:800";close.onclick=()=>overlay.remove();panel.append(close);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove()});document.body.append(overlay);}
function addButton(box,id,label,kind){if(!box||document.getElementById(id))return;const b=document.createElement("button");b.id=id;b.type="button";b.className="settings-item";b.textContent=label;b.style.cssText="display:block;width:100%;padding:12px 14px;margin:5px 0;border:1px solid #e5e7eb;border-radius:12px;background:#ffffff;color:#172033;text-align:left;font-weight:800;cursor:pointer;box-shadow:0 2px 8px rgba(15,23,42,.05)";b.addEventListener("click",()=>openPicker(kind));box.append(b);}
function init(){applyApp(get("p2p-app-theme","current"));applyChat(get("p2p-chat-theme","chat-current"));const settings=document.querySelector("#settingsModal .settings-list");
if(settings){
 addButton(settings,"p2pAppThemeButton","🎨 App Background","app");
 addButton(settings,"p2pChatThemeMenuButton","🖼️ Message Background","chat");
 const logoPicker=settings.querySelector('button[onclick*="openAppLogoPicker"]');
 const logoutInSettings=[...settings.querySelectorAll("button,a")].find(x=>/log\\s*out/i.test(x.textContent||""));
 const anchor=logoPicker||logoutInSettings;
 if(anchor){
  settings.insertBefore(document.getElementById("p2pAppThemeButton"),anchor);
  settings.insertBefore(document.getElementById("p2pChatThemeMenuButton"),anchor);
 }
}
else{
 const logout=[...document.querySelectorAll("button,a")].find(x=>/log\s*out/i.test(x.textContent||""));
 if(logout&&logout.parentElement){const host=logout.parentElement;addButton(host,"p2pAppThemeButton","🎨 App Background","app");addButton(host,"p2pChatThemeMenuButton","🖼️ Message Background","chat");host.insertBefore(document.getElementById("p2pAppThemeButton"),logout);host.insertBefore(document.getElementById("p2pChatThemeMenuButton"),logout);}
}const chatMenu=document.getElementById("chatMenu");if(chatMenu&&!document.getElementById("p2pChatThemeButton")){const b=document.createElement("button");b.id="p2pChatThemeButton";b.type="button";b.textContent="🖼️ Message Background";b.className="settings-item";b.style.cssText="display:block;width:100%;padding:12px 14px;margin:5px 0;border:1px solid #e5e7eb;border-radius:12px;background:#ffffff;color:#172033;text-align:left;font-weight:800;cursor:pointer;box-shadow:0 2px 8px rgba(15,23,42,.05)";b.addEventListener("click",()=>openPicker("chat"));chatMenu.insertBefore(b,chatMenu.firstChild)}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
