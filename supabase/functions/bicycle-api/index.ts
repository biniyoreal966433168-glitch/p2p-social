import{createClient}from"https://esm.sh/@supabase/supabase-js@2";


const corsHeaders={
 "Access-Control-Allow-Origin":"*",
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS"
 };

 const supabase=createClient(
 Deno.env.get("SUPABASE_URL")!,
 Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
 );

 const rawBicycleApiUrl=Deno.env.get("BICYCLE_API_URL")||"";
 // Older Supabase secrets accidentally included a pasted separator and endpoint suffix.
 // Example: "https://host.trycloudflare.com     |/v1/admin/sweep-to-main".
 // Keep only the URL before the separator and normalize whitespace/trailing slashes.
 const bicycleApiBase=rawBicycleApiUrl.split("|",1)[0].trim().replace(/\s+/g,"").replace(/\/+$/,"");
 let BICYCLE_API_URL:string;
 try{
  const parsedBicycleUrl=new URL(bicycleApiBase);
  if(!["http:","https:"].includes(parsedBicycleUrl.protocol)||!parsedBicycleUrl.hostname)throw new Error("BICYCLE_API_URL must be an HTTP(S) URL");
  BICYCLE_API_URL=parsedBicycleUrl.origin;
 }catch(error){
  throw new Error("Invalid BICYCLE_API_URL configuration: "+(error instanceof Error?error.message:String(error)));
 }
 const BICYCLE_API_TOKEN=Deno.env.get("BICYCLE_API_TOKEN")||"";

 async function bicycleFetch(path:string,method="GET",body?:unknown,timeoutMs=25000){
 const endpoint=String(path||"").trim().replace(/^\/+/, "");
 const requestUrl=new URL(endpoint,BICYCLE_API_URL+"/").toString();
 const requestEvidence={method,endpoint:requestUrl,request_body:body??null};
 let response:Response;
 try{
  const signal=timeoutMs>0?AbortSignal.timeout(timeoutMs):undefined;
  response=await fetch(requestUrl,{method,headers:{Authorization:`Bearer ${BICYCLE_API_TOKEN}`,"Content-Type":"application/json",Accept:"application/json"},body:body===undefined?undefined:JSON.stringify(body),...(signal?{signal}:{})});
 }catch(cause){
  const reason=cause instanceof Error?cause.message:String(cause),timedOut=timeoutMs>0&&((cause as any)?.name==="TimeoutError"||(cause as any)?.name==="AbortError");
  const error=new Error(timedOut?`Bicycle request timed out after ${timeoutMs} ms: ${requestUrl}`:`Bicycle request failed at ${requestUrl}: ${reason}`);
  (error as any).endpoint=requestUrl;(error as any).timeout=timedOut;(error as any).bicycleResponse={...requestEvidence,http_status:null,response_body:null,raw_response:null,transport_error:reason,outcome:"unknown"};throw error;
 }
 const raw=await response.text();let data:any;try{data=raw?JSON.parse(raw):{}}catch{data={raw_response:raw}};
 if(!response.ok){
  const rawMessage=typeof data==="string"?data:String(data?.message||data?.error||data?.detail||`Bicycle HTTP ${response.status}`);
  const cloudflareCode=(rawMessage.match(/Error code\s*(\d{3})/i)||rawMessage.match(/\b(502|520|521|522|523|524|1033|1016)\b/i)||[])[1];
  const message=cloudflareCode?`Cloudflare ${cloudflareCode} from Bicycle origin at ${requestUrl}`:rawMessage.slice(0,1000);
  const error=new Error(message);(error as any).status=response.status;(error as any).endpoint=requestUrl;
  (error as any).bicycleResponse={...requestEvidence,http_status:response.status,response_body:data,raw_response:raw.slice(0,12000),response_headers:Object.fromEntries(response.headers.entries())};throw error;
 }
 return data;
}

async function bicycleReadiness(){
 if(!BICYCLE_API_TOKEN)throw new Error("Bicycle API token is not configured");
 const checks=await Promise.all(["v1/system/sync","metrics"].map(async path=>{
  const data=await bicycleFetch(path,"GET",undefined,6000);
  return {path:"/"+path,reachable:true,response_status:data?.status||"available"};
 }));
 return {ready:true,checks,scope:"API and runtime reachability only; processor-specific readiness requires a dedicated Bicycle readiness endpoint"};
}

function isTonMessageHash(value:unknown):boolean{
 const hash=String(value??"").replace(/^0x/i,"").trim();
 if(/^[0-9a-f]{64}$/i.test(hash))return true;
 if(!/^[A-Za-z0-9+/_-]{43,44}={0,2}$/.test(hash))return false;
 try{const base64=hash.replace(/-/g,"+").replace(/_/g,"/").replace(/=+$/,"");return atob(base64+"=".repeat((4-base64.length%4)%4)).length===32;}catch{return false;}
}
function transactionHash(data:any):string|null{
 const candidates=[data?.transaction_hash,data?.tx_hash,data?.hash,data?.transaction?.hash,data?.transaction?.transaction_hash,data?.result?.transaction_hash,data?.result?.tx_hash,data?.bicycle_response?.transaction_hash];
 for(const candidate of candidates){
  const value=String(candidate??"").replace(/^0x/i,"").trim();
  if(/^[0-9a-f]{64}$/i.test(value))return value.toLowerCase();
  // TON explorers and APIs may return the 256-bit transaction hash as base64url.
  if(/^[A-Za-z0-9_-]{43,44}$/.test(value))return value.replace(/=+$/,"");
 }
 return null;
}
function externalMessageHash(data:any):string|null{
 const candidates=[data?.message_hash,data?.external_message_hash,data?.message?.hash,data?.external_message?.hash,data?.result?.message_hash,data?.result?.external_message_hash,data?.result?.message?.hash];
 for(const candidate of candidates){const value=String(candidate??"").replace(/^0x/i,"").trim();if(isTonMessageHash(value))return /^[0-9a-f]{64}$/i.test(value)?value.toLowerCase():value;}
 return null;
}
function tonViewerUrl(data:any):string|null{
 const hash=transactionHash(data)||externalMessageHash(data);
 return hash?"https://tonviewer.com/transaction/"+hash:null;
}

function broadcastAcknowledged(data:any):boolean{
 // Bicycle success is accepted only in its exact broadcast acknowledgment contract.
 // transaction_hash is optional; the external message_hash is mandatory.
 const messageHash=typeof data?.message_hash==="string"?data.message_hash.trim():"";
 return !!data&&typeof data==="object"&&
  data.success===true&&
  data.submitted===true&&
  data.confirmation_status==="broadcast"&&
  isTonMessageHash(messageHash);
}
function definitiveBroadcastFailure(error:any):boolean{
 const response=error?.bicycleResponse;
 if(response&&typeof response==="object"){
  // Bicycle explicitly reports uncertainty after attempting to broadcast.
  // Never downgrade this to a normal failure just because success is false or
  // an explanatory error string is present.
  if(response.submitted==="unknown")return false;
  if(response.success===true)return false; // malformed success response: reconcile, do not retry
  if(response.submitted===false&&response.success===false)return true;
  if(!transactionHash(response)){
   const status=String(response.status??"").toLowerCase();
   if(response.success===false||response.error||["failed","rejected","error"].includes(status))return true;
  }
 }
 const httpStatus=Number(error?.status||0);
 return httpStatus>=400&&httpStatus<500&&![408,409,425,429].includes(httpStatus);
}
function transactionStatus(_data:any):"broadcast"{
 // A broadcast acknowledgment is not blockchain confirmation. Keep the request in
 // broadcast state whether or not Bicycle returned a transaction hash.
 return "broadcast";
}
function uncertainBroadcastMessage(currency:string,stage:string){
 return currency+" "+stage+" outcome is ambiguous. Status is broadcast_unknown; keep the original query_id blocked and inspect that request before any retry.";
}


 function json(data:unknown,status=200){
 return new Response(JSON.stringify(data),{
 status,
 headers:{
 ...corsHeaders,
 "Content-Type":"application/json"
 }
 });
 }

 function getUserId(body:any){
 const userId=String(
 body?.user_id||
 body?.userId||
 ""
 ).trim();

 if(!userId)
 throw new Error("Missing user_id");

 return userId;
 }

 async function getTonBalance(address:string){
 const response=await fetch(
 `https://toncenter.com/api/v2/getAddressBalance?address=${encodeURIComponent(address)}`,
 {headers:{Accept:"application/json"},signal:AbortSignal.timeout(20000)}
 );
 const text=await response.text();
 let data:any;
 try{data=JSON.parse(text)}catch{throw new Error("Invalid TON Center balance response")}
 if(!response.ok||data?.ok!==true){
 throw new Error(data?.error||data?.description||`TON Center HTTP ${response.status}`);
 }
 const rawBalance=String(data?.result??"");
 const nanoTon=Number(rawBalance);
 if(!Number.isFinite(nanoTon)||nanoTon<0)throw new Error("Invalid TON balance returned by TON Center");
 return{balance:nanoTon/1_000_000_000,balance_raw:rawBalance};
}

const usdtBalanceCache=new Map<string,{expiresAt:number;value:any}>();
const usdtBalanceInflight=new Map<string,Promise<any>>();
async function getUsdtBalance(address:string){
 const cached=usdtBalanceCache.get(address);
 if(cached&&cached.expiresAt>Date.now())return cached.value;
 const pending=usdtBalanceInflight.get(address);
 if(pending)return await pending;
 const request=(async()=>{
  const jettonMaster="0:B113A994B5024A16719F69139328EB759596C38A25F59028B146FECDC3621DFE";
  const apiKey=Deno.env.get("TONCENTER_API_KEY")||Deno.env.get("TONCENTER_API_TOKEN")||"";
  const headers:Record<string,string>={Accept:"application/json"};
  if(apiKey)headers["X-API-Key"]=apiKey;
  let response:Response|null=null,data:any=null,lastError:Error|null=null;
  for(let attempt=0;attempt<3;attempt++){
   try{
    response=await fetch(`https://toncenter.com/api/v3/jetton/wallets?owner_address=${encodeURIComponent(address)}&jetton_address=${encodeURIComponent(jettonMaster)}&limit=100`,{headers,signal:AbortSignal.timeout(20000)});
    const body=await response.text();
    try{data=JSON.parse(body)}catch{throw new Error("Invalid TON Center USDT balance response")}
    if(response.ok)break;
    lastError=new Error(String(data?.error||data?.message||`TON Center HTTP ${response.status}`));
    if(response.status!==429&&response.status<500)throw lastError;
    if(attempt<2){
     const retryAfter=Number(response.headers.get("retry-after")||0);
     await new Promise(resolve=>setTimeout(resolve,retryAfter>0?Math.min(2500,retryAfter*1000):500*(attempt+1)));
    }
   }catch(error){
    lastError=error instanceof Error?error:new Error(String(error));
    if(attempt===2)throw lastError;
    await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)));
   }
  }
  if(!response?.ok)throw lastError||new Error("TON Center USDT balance request failed");
  const wallet=Array.isArray(data?.jetton_wallets)?data.jetton_wallets[0]:null;
  const rawBalance=String(wallet?.balance??"0"),raw=Number(rawBalance);
  if(!Number.isFinite(raw)||raw<0)throw new Error("Invalid USDT balance returned by TON Center");
  return{balance:raw/1_000_000,balance_raw:rawBalance,jetton_wallet:wallet?.address??null,jetton_master:jettonMaster};
 })();
 usdtBalanceInflight.set(address,request);
 try{
  const value=await request;
  usdtBalanceCache.set(address,{expiresAt:Date.now()+3000,value});
  return value;
 }finally{usdtBalanceInflight.delete(address)}
}

function normalizeTonAddress(input:string):string|null{
 const value=String(input||"").trim();
 const raw=value.match(/^(-1|0):([0-9a-fA-F]{64})$/);
 if(raw)return raw[1]+":"+raw[2].toLowerCase();
 if(!/^[A-Za-z0-9_-]{48}$/.test(value))return null;
 try{
  let encoded=value.replace(/-/g,"+").replace(/_/g,"/");
  encoded+="=".repeat((4-encoded.length%4)%4);
  const binary=atob(encoded);if(binary.length!==36)return null;
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  if((bytes[0]&0x80)!==0)return null;
  if((bytes[0]&0x3f)!==0x11)return null;
  const wc=bytes[1]>127?bytes[1]-256:bytes[1];
  if(wc!==-1&&wc!==0)return null;
  let crc=0;
  for(let i=0;i<34;i++){crc^=bytes[i]<<8;for(let bit=0;bit<8;bit++)crc=(crc&0x8000)?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}
  if(bytes[34]!==((crc>>8)&255)||bytes[35]!== (crc&255))return null;
  const hash=Array.from(bytes.slice(2,34),b=>b.toString(16).padStart(2,"0")).join("");
  return wc+":"+hash;
 }catch{return null}
}
function friendlyTonAddress(input:string):string{
 const normalized=normalizeTonAddress(input);
 if(!normalized)throw new Error("Invalid TON address: cannot encode the registered USDT Jetton wallet");
 const [wcText,hashText]=normalized.split(":");
 const wc=Number(wcText);
 if(!Number.isInteger(wc)||![-1,0].includes(wc)||!/^[0-9a-f]{64}$/i.test(hashText))throw new Error("Unsupported TON workchain or address hash");
 const bytes=new Uint8Array(36);
 bytes[0]=0x11;
 bytes[1]=wc<0?255:wc;
 for(let i=0;i<32;i++)bytes[i+2]=parseInt(hashText.slice(i*2,i*2+2),16);
 let crc=0;
 for(let i=0;i<34;i++){crc^=bytes[i]<<8;for(let bit=0;bit<8;bit++)crc=(crc&0x8000)?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}
 bytes[34]=(crc>>8)&255;bytes[35]=crc&255;
 let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
 return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/ ,"");
}
async function getMainWalletBalanceFast(currency:string,address:string){
 if(currency==="TON"){
  const response=await fetch("https://toncenter.com/api/v2/getAddressBalance?address="+encodeURIComponent(address),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
  const raw=await response.text();let data:any;try{data=JSON.parse(raw)}catch{throw new Error("Invalid main-wallet TON balance response")}
  if(!response.ok||data?.ok!==true)throw new Error(data?.error||data?.description||"TON Center HTTP "+response.status);
  const nano=Number(data?.result);if(!Number.isFinite(nano)||nano<0)throw new Error("Invalid main-wallet TON balance");return nano/1_000_000_000;
 }
 const master="0:B113A994B5024A16719F69139328EB759596C38A25F59028B146FECDC3621DFE",key=Deno.env.get("TONCENTER_API_KEY")||Deno.env.get("TONCENTER_API_TOKEN")||"";
 const headers:Record<string,string>={Accept:"application/json"};if(key)headers["X-API-Key"]=key;
 const url="https://toncenter.com/api/v3/jetton/wallets?owner_address="+encodeURIComponent(address)+"&jetton_address="+encodeURIComponent(master)+"&limit=100";
 const response=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});
 const raw=await response.text();let data:any;try{data=JSON.parse(raw)}catch{throw new Error("Invalid main-wallet USDT balance response")}
 if(!response.ok)throw new Error(data?.error||data?.message||"TON Center HTTP "+response.status);
 const wallet=Array.isArray(data?.jetton_wallets)?data.jetton_wallets[0]:null,units=Number(wallet?.balance??0);
 if(!Number.isFinite(units)||units<0)throw new Error("Invalid main-wallet USDT balance");return units/1_000_000;
}
async function saveBalanceSnapshot(
 userId:string,
 currency:string,
 address:string,
 balance:number,
 balanceRaw:string
 ){
 const{data,error}=await supabase.rpc("record_bicycle_balance_snapshot",{
  p_user_id:userId,
  p_currency:currency,
  p_address:address,
  p_balance:balance,
  p_balance_raw:balanceRaw
 });

 if(error)throw error;
 if(!data?.snapshot)throw new Error("Balance snapshot was not saved");

 return {
  ...data.snapshot,
  deposit_recorded:data.deposit_recorded===true,
  deposit_amount:Number(data.deposit_amount||0),
  deposit_reason:String(data.reason||"")
 };
 }

function addressCurrency(value:any):string{
 const raw=String(value??"").trim().toUpperCase();
 if(raw==="TON"||raw==="NATIVE"||raw==="NATIVE TON")return "TON";
 if(raw==="USDT"||raw.includes("TETHER")||raw.includes("JETTON"))return "USDT";
 return "";
}

function addressValue(item:any):string{
 if(typeof item==="string")return item.trim();
 const candidates=[item?.address,item?.deposit_address,item?.wallet_address,item?.owner_address,item?.account_address,item?.user_address];
 for(const value of candidates){const address=String(value??"").trim();if(address)return address;}
 return "";
}

function normalizeBicycleAddressList(payload:any):any[]{
 const rows:any[]=[];
 const visit=(value:any,keyCurrency="")=>{
  if(value==null)return;
  if(Array.isArray(value)){for(const item of value)visit(item,keyCurrency);return;}
  if(typeof value!=="object")return;
  const currency=addressCurrency(value.currency??value.asset??value.token??value.symbol??value.type??keyCurrency);
  const address=addressValue(value);
  if(currency&&address){rows.push({...value,currency,address});return;}
  for(const key of ["addresses","data","result","items","wallets","deposit_addresses"])if(value[key]!=null)visit(value[key],keyCurrency);
  for(const key of ["TON","USDT","ton","usdt"])if(value[key]!=null)visit(value[key],key);
 };
 visit(payload);
 return rows;
}

async function listBicycleDepositAddresses(userId:string){
 const listed=await bicycleFetch(`/v1/address/all?user_id=${encodeURIComponent(userId)}`);
 return normalizeBicycleAddressList(listed);
}

function addressFromNewResponse(payload:any,currency:string):any|null{
 const rows=normalizeBicycleAddressList(payload);
 const found=rows.find((item:any)=>item.currency===currency);
 if(found)return found;
 const candidates=[payload,payload?.data,payload?.result,payload?.address_data];
 for(const item of candidates){
  const address=addressValue(item);
  if(address)return {currency,address,...(item&&typeof item==="object"?item:{})};
 }
 return null;
}

async function createAndReloadBicycleAddress(userId:string,currency:string,current:any[]){
 const existing=current.find((item:any)=>item.currency===currency&&item.address);
 if(existing)return {entry:existing,created:false};
 const created=await bicycleFetch("/v1/address/new","POST",{user_id:userId,currency});
 const fromCreate=addressFromNewResponse(created,currency);
 const reloaded=await listBicycleDepositAddresses(userId);
 const fromList=reloaded.find((item:any)=>item.currency===currency&&item.address);
 const entry=fromList||fromCreate;
 if(!entry?.address){
  throw new Error(`Bicycle /v1/address/new did not return a ${currency} address and /v1/address/all did not list one. Check Bicycle address persistence and response format.`);
 }
 return {entry,created:true};
}

async function ensureBicycleDepositAddresses(userId:string,includeUSDT=true,discoverUSDT=true){
 let current:any[]=[];
 try{current=await listBicycleDepositAddresses(userId)}
 catch(error){console.warn("[address] Bicycle address listing unavailable; using saved registrations",error instanceof Error?error.message:String(error));}
 const{data:savedRows,error:savedError}=await supabase.from("bicycle_deposit_addresses").select("currency,address,jetton_wallet_address").eq("user_id",userId);
 if(savedError)throw savedError;
 const savedEntry=(currency:string)=>((savedRows||[]).find((item:any)=>String(item.currency||"").toUpperCase()===currency&&String(item.address||"").trim())||null);
 const savedTonOwner=String(savedEntry("TON")?.address||"").trim();
 const savedUsdtOwner=String(savedEntry("USDT")?.address||"").trim();
 if(savedTonOwner&&savedUsdtOwner){
  const normalizedTon=normalizeTonAddress(savedTonOwner),normalizedUsdt=normalizeTonAddress(savedUsdtOwner);
  if(!normalizedTon||!normalizedUsdt||normalizedTon!==normalizedUsdt){
   throw new Error("Registered TON and USDT owner addresses are invalid or do not match. Ask an admin to repair the wallet before continuing.");
  }
 }
 let tonEntry=current.find((item:any)=>item.currency==="TON"&&item.address)||savedEntry("TON");
 if(!tonEntry){
  const provisioned=await createAndReloadBicycleAddress(userId,"TON",current);
  tonEntry=provisioned.entry;
  current=await listBicycleDepositAddresses(userId);
  const listedTon=current.find((item:any)=>item.currency==="TON"&&item.address);
  if(listedTon)tonEntry=listedTon;
  else if(!tonEntry)tonEntry=savedEntry("TON");
 }
 const tonAddress=String(tonEntry?.address||"").trim();
 if(!tonAddress)throw new Error("Bicycle TON deposit address is not registered after provisioning");
 if(!normalizeTonAddress(tonAddress))throw new Error("Registered TON owner address is invalid. Ask an admin to repair the wallet; no address was overwritten.");
 if(!includeUSDT){
  const{error}=await supabase.from("bicycle_deposit_addresses").upsert({user_id:userId,currency:"TON",address:tonAddress,jetton_wallet_address:null},{onConflict:"user_id,currency"});
  if(error)throw error;
  return {TON:tonAddress,owner_address:tonAddress,usdt_registered:false,USDT_JETTON:""};
 }
 let usdtEntry=current.find((item:any)=>item.currency==="USDT"&&item.address)||savedEntry("USDT");
 if(!usdtEntry){
  const provisioned=await createAndReloadBicycleAddress(userId,"USDT",current);
  usdtEntry=provisioned.entry;
  current=await listBicycleDepositAddresses(userId);
  const listedUsdt=current.find((item:any)=>item.currency==="USDT"&&item.address);
  if(listedUsdt)usdtEntry=listedUsdt;
  else if(!usdtEntry)usdtEntry=savedEntry("USDT");
 }
 // Always obtain the deterministic USDT Jetton wallet from Bicycle when the
 // saved row has no Jetton address. Do not guess from a generic USDT row address:
 // that field may contain the TON owner/proxy address instead of the Jetton wallet.
 let usdtJettonAddress=String(
  usdtEntry?.jetton_wallet_address||
  savedEntry("USDT")?.jetton_wallet_address||
  ""
 ).trim();
 if(!normalizeTonAddress(usdtJettonAddress)||normalizeTonAddress(usdtJettonAddress)===normalizeTonAddress(tonAddress)){
  const generatedUsdt=await bicycleFetch("/v1/address/new","POST",{user_id:userId,currency:"USDT"});
  const generatedAddress=String(
   generatedUsdt?.jetton_wallet_address||
   generatedUsdt?.jetton_wallet||
   generatedUsdt?.address||
   generatedUsdt?.deposit_address||
   generatedUsdt?.wallet_address||
   ""
  ).trim();
  const normalizedGenerated=normalizeTonAddress(generatedAddress);
  const generatedOwner=normalizeTonAddress(String(generatedUsdt?.owner_address||generatedUsdt?.ton_owner_address||""));
  if(!normalizedGenerated||normalizedGenerated===normalizeTonAddress(tonAddress)){
   throw new Error("Bicycle did not return a valid USDT Jetton wallet address distinct from the TON owner.");
  }
  if(generatedOwner&&generatedOwner!==normalizeTonAddress(tonAddress)){
   throw new Error("Bicycle returned a USDT Jetton wallet for a different TON owner.");
  }
  usdtJettonAddress=generatedAddress;
 }
 if(discoverUSDT){
  try{
   const chainUsdt=await getUsdtBalance(tonAddress);
   const chainJetton=String(chainUsdt.jetton_wallet||"").trim();
   if(chainJetton){
    const normalizedChain=normalizeTonAddress(chainJetton);
    const normalizedSaved=normalizeTonAddress(usdtJettonAddress);
    if(!normalizedChain||normalizedChain!==normalizedSaved){
     throw new Error("Bicycle-derived USDT Jetton wallet does not match the deployed on-chain Jetton wallet.");
    }
    usdtJettonAddress=chainJetton;
   }
  }catch(error){
   const message=error instanceof Error?error.message:String(error);
   if(message.includes("does not match the deployed on-chain"))throw error;
   console.warn("[address] USDT on-chain deployment check deferred; deterministic Bicycle Jetton address retained",message);
  }
 }
 if(!normalizeTonAddress(usdtJettonAddress)||normalizeTonAddress(usdtJettonAddress)===normalizeTonAddress(tonAddress)){
  throw new Error("USDT Jetton wallet address failed validation; refusing to save it.");
 }
 const{error}=await supabase.from("bicycle_deposit_addresses").upsert([
  {user_id:userId,currency:"TON",address:tonAddress,jetton_wallet_address:null},
  {user_id:userId,currency:"USDT",address:tonAddress,jetton_wallet_address:usdtJettonAddress||null}
 ],{onConflict:"user_id,currency"});
 if(error)throw error;
 return {TON:tonAddress,USDT:tonAddress,USDT_JETTON:usdtJettonAddress,owner_address:tonAddress,usdt_registered:!!usdtJettonAddress};
}
 Deno.serve(async req=>{
 if(req.method==="OPTIONS")
 return new Response("ok",{headers:corsHeaders});

 try{
 const body=await req.json();
 const action=body?.action;

 if(!action)
 return json({error:"Missing action"},400);

 const authHeader=req.headers.get("Authorization")||"";
const token=authHeader.replace(/^Bearer\s+/i,"").trim();
if(!token)return json({error:"Unauthorized"},401);
const{data:authData,error:authError}=await supabase.auth.getUser(token);
if(authError||!authData?.user)return json({error:"Invalid or expired session"},401);
const userId=authData.user.id;
if(body?.user_id&&String(body.user_id)!==userId)return json({error:"User ID does not match authenticated session"},403);

if(action==="admin_blockchain_status"){
 const{data:adminProfile,error:adminProfileError}=await supabase
  .from("profiles").select("username,is_admin,role").eq("id",userId).maybeSingle();
 if(adminProfileError)throw adminProfileError;
 const adminUsername=String(adminProfile?.username||"").replace(/^@/,"").toLowerCase();
 if(adminProfile?.is_admin!==true&&String(adminProfile?.role||"").toLowerCase()!=="admin"&&adminUsername!=="p2p_social_admin"){
  return json({success:false,error:"Admin access required"},403);
 }

 const probePost=async(path:string)=>{
  try{
   await bicycleFetch(path,"POST",{},7000);
   return {status:"unexpected_success",http_status:200,detail:"Empty probe was accepted; no transaction was intentionally requested."};
  }catch(error){
   const status=Number((error as any)?.status||0);
   const message=error instanceof Error?error.message:String(error);
   if(status===400||status===422)return {status:"available",http_status:status,detail:"Route responded to a safe validation-only request; no sweep was submitted."};
   if(status===404)return {status:"not_found",http_status:status,detail:message};
   if(status===401||status===403)return {status:"auth_error",http_status:status,detail:message};
   return {status:"unavailable",http_status:status||null,detail:message};
  }
 };
 const probeGet=async(path:string)=>{
  try{
   const data=await bicycleFetch(path,"GET",undefined,7000);
   return {status:"available",http_status:200,data};
  }catch(error){
   const status=Number((error as any)?.status||0);
   return {status:status===404?"not_found":"unavailable",http_status:status||null,detail:error instanceof Error?error.message:String(error)};
  }
 };

 const[systemSync,metrics,tonSweepRoute,usdtSweepRoute,sweepsResult,withdrawalsResult]=await Promise.all([
  probeGet("/v1/system/sync"),
  probeGet("/metrics"),
  probePost("/v1/admin/sweep-to-main"),
  probePost("/v1/admin/usdt-sweep-to-main"),
  supabase.from("bicycle_sweep_requests").select("*").order("created_at",{ascending:false}).limit(10),
  supabase.from("bicycle_withdrawals").select("*").order("created_at",{ascending:false}).limit(10)
 ]);
 if(sweepsResult.error)throw sweepsResult.error;
 if(withdrawalsResult.error)throw withdrawalsResult.error;

 const routes=[
  {method:"GET",path:"/v1/system/sync",purpose:"Bicycle mainnet synchronization and node health",status:systemSync.status,probe:"live safe GET"},
  {method:"GET",path:"/metrics",purpose:"Processor metrics and runtime counters",status:metrics.status,probe:"live safe GET"},
  {method:"GET",path:"/v1/address/all",purpose:"List generated deposit addresses for a user",status:"integration_configured",probe:"not called by diagnostics"},
  {method:"POST",path:"/v1/address/new",purpose:"Create or retrieve a TON/USDT deposit address",status:"integration_configured",probe:"not called; may create an address"},
  {method:"POST",path:"/v1/admin/sweep-preview",purpose:"Read-only USDT ownership, sweepable amount and TON fee preflight",status:"integration_configured",probe:"not called by diagnostics"},
  {method:"POST",path:"/v1/admin/sweep-to-main",purpose:"TON source-wallet sweep to the main wallet",status:tonSweepRoute.status,probe:"safe validation-only POST"},
  {method:"POST",path:"/v1/admin/usdt-sweep-to-main",purpose:"USDT Jetton source-wallet sweep to the main wallet",status:usdtSweepRoute.status,probe:"safe validation-only POST"},
  {method:"GET",path:"/v1/deposit/history",purpose:"Deposit transaction history",status:"integration_configured",probe:"not called by diagnostics"},
  {method:"GET",path:"/v1/deposit/income",purpose:"Deposit income records",status:"integration_configured",probe:"not called by diagnostics"},
  {method:"GET",path:"/v1/income",purpose:"Income and credit history",status:"integration_configured",probe:"not called by diagnostics"},
  {method:"POST",path:"/v1/withdrawal/direct-ton",purpose:"Broadcast TON withdrawal from main wallet",status:"integration_configured",probe:"not called; would move funds"},
  {method:"POST",path:"/v1/withdrawal/direct-usdt",purpose:"Broadcast USDT withdrawal from main wallet",status:"integration_configured",probe:"not called; would move funds"}
 ];

 const sweepRows=sweepsResult.data||[];
 const sweepActivity={
  submitted:sweepRows.filter((x:any)=>String(x.status||"").toLowerCase()==="submitted").length,
  broadcast:sweepRows.filter((x:any)=>String(x.status||"").toLowerCase()==="broadcast").length,
  confirmed:sweepRows.filter((x:any)=>["confirmed","transaction_confirmed","completed","settled"].includes(String(x.status||"").toLowerCase())).length,
  unknown:sweepRows.filter((x:any)=>["unknown","broadcast_unknown","broadcast_partial","processing","pending"].includes(String(x.status||"").toLowerCase())).length,
  failed:sweepRows.filter((x:any)=>["failed","rejected","error","cancelled","canceled"].includes(String(x.status||"").toLowerCase())).length,
  records_checked:sweepRows.length,
  window:"latest 10 recorded sweep requests"
 };
 return json({
  success:true,
  checked_at:new Date().toISOString(),
  bicycle_api_base:BICYCLE_API_URL,
  sweep_activity:sweepActivity,
  diagnostics_note:"Sweep routes are tested with empty validation-only requests. A route marked available means its handler responded to validation; it does not mean a real transfer was broadcast.",
  health:{system_sync:systemSync,metrics},
  routes,
  latest_sweeps:sweepsResult.data||[],
  latest_withdrawals:withdrawalsResult.data||[]
 });
}

if(action==="withdrawal_policy"){
 const[globalResult,userResult]=await Promise.all([
  supabase.from("admin_wallet_policy").select("*").eq("id",true).maybeSingle(),
  supabase.from("admin_user_wallet_policy").select("*").eq("user_id",userId).maybeSingle()
 ]);
 if(globalResult.error||userResult.error)throw globalResult.error||userResult.error;
 const globalPolicy=globalResult.data||{},userPolicy=userResult.data||{};
 const effective=(key:string)=>userPolicy[key]!==null&&userPolicy[key]!==undefined?userPolicy[key]:(globalPolicy[key]??0);
 return json({success:true,withdrawal_fee_percent:Number(effective("withdrawal_fee_percent")),withdrawal_fixed_ton:Number(effective("withdrawal_fixed_ton")),withdrawal_fixed_usdt:Number(effective("withdrawal_fixed_usdt")),withdrawal_suspended:false,locked_ton:0,locked_usdt:0});
}
if(action==="available_balance"){
 const{data:balanceRow,error:balanceError}=await supabase
  .from("usdt_balances")
  .select("usdt_balance")
  .eq("user_id",userId)
  .maybeSingle();
 if(balanceError)throw balanceError;
 const{data:lockedValue,error:lockedError}=await supabase.rpc(
  "get_p2p_locked_balance",
  {p_user_id:userId,p_currency:"USDT"}
 );
 if(lockedError)throw lockedError;
 const total=Number(balanceRow?.usdt_balance??0);
 const locked=Number(lockedValue??0);
 if(!Number.isFinite(total)||!Number.isFinite(locked)||total<0||locked<0)
  throw new Error("Invalid USDT account balance data");
 const available=Math.max(0,total-locked);
 return json({
  success:true,
  currency:"USDT",
  total_balance:total,
  locked_balance:locked,
  available_balance:available
 });
}


 if(action==="address"){
 const currency=String(body.currency||"").toUpperCase();
 if(!["TON","USDT"].includes(currency))return json({error:"Currency must be TON or USDT"},400);
 const addresses=await ensureBicycleDepositAddresses(userId,currency==="USDT",false);
 const address=String(addresses[currency as "TON"|"USDT"]||"").trim();
 if(!address)throw new Error(`No ${currency} deposit address available after provisioning`);
 return json({address,currency,user_id:userId,saved:true,network:"TON",provisioned:true,owner_address:addresses.owner_address,jetton_wallet_address:currency==="USDT"?(addresses.USDT_JETTON||null):null,usdt_registered:currency==="USDT"?addresses.usdt_registered:false,jetton_status:currency==="USDT"?(addresses.USDT_JETTON?"available":"pending"):"not_applicable"});
}

if(action==="balance"){
 const currency=String(body.currency||"USDT").toUpperCase();
 if(!["TON","USDT"].includes(currency))return json({error:"Currency must be TON or USDT"},400);
 const addresses=await ensureBicycleDepositAddresses(userId,currency==="USDT",false);
 const address=String(addresses[currency as "TON"|"USDT"]||"").trim();
 if(!address)return json({error:"No registered "+currency+" deposit address is available."},404);
 if(currency==="TON"){
  try{
   const ton=await getTonBalance(address);
   await saveBalanceSnapshot(userId,"TON",address,ton.balance,ton.balance_raw);
   return json({currency:"TON",network:"TON",address,balance:ton.balance_raw,balance_ton:ton.balance,stale:false});
  }catch(error){
   const{data:snapshot,error:snapshotError}=await supabase.from("bicycle_balance_snapshots")
    .select("balance,balance_raw,checked_at").eq("user_id",userId).eq("currency","TON")
    .order("checked_at",{ascending:false}).limit(1).maybeSingle();
   if(snapshotError)throw snapshotError;
   const previous=Number(snapshot?.balance);
   if(snapshot&&Number.isFinite(previous)&&previous>=0)return json({
    currency:"TON",network:"TON",address,balance:String(snapshot.balance_raw??0),
    balance_ton:previous,stale:true,balance_checked_at:snapshot.checked_at
   });
   throw error;
  }
 }
 const ownerAddress=String(addresses.owner_address||address).trim();
 let usdt:any;
 try{usdt=await getUsdtBalance(ownerAddress)}
 catch(error){
  const message=error instanceof Error?error.message:String(error);
  {
   const{data:snapshot,error:snapshotError}=await supabase.from("bicycle_balance_snapshots")
    .select("balance,balance_raw,checked_at").eq("user_id",userId).eq("currency","USDT")
    .order("checked_at",{ascending:false}).limit(1).maybeSingle();
   if(snapshotError)throw snapshotError;
   if(snapshot){
    const previous=Number(snapshot.balance);
    if(Number.isFinite(previous)&&previous>=0)return json({
     currency:"USDT",network:"TON",address:ownerAddress,owner_address:ownerAddress,
     jetton_wallet_address:addresses.USDT_JETTON||null,usdt_registered:!!addresses.USDT_JETTON,
     jetton_status:addresses.USDT_JETTON?"available":"pending",
     balance:String(snapshot.balance_raw??0),usdt_balance:previous,decimals:6,
     stale:true,balance_checked_at:snapshot.checked_at
    });
   }
  }
  throw error;
 }
 const discoveredJetton=String(usdt.jetton_wallet||"").trim();
 const savedJetton=String(addresses.USDT_JETTON||"").trim();
 if(discoveredJetton&&savedJetton&&discoveredJetton!==savedJetton)throw new Error("Bicycle USDT Jetton wallet does not match the on-chain Jetton wallet.");
 const jettonAddress=discoveredJetton||savedJetton;
 if(discoveredJetton){
  const{error:saveJettonError}=await supabase.from("bicycle_deposit_addresses")
   .upsert({user_id:userId,currency:"USDT",address:ownerAddress,jetton_wallet_address:discoveredJetton},{onConflict:"user_id,currency"});
  if(saveJettonError)throw saveJettonError;
 }
 await saveBalanceSnapshot(userId,"USDT",ownerAddress,usdt.balance,usdt.balance_raw);
 return json({
  currency:"USDT",network:"TON",address:ownerAddress,owner_address:ownerAddress,
  jetton_wallet_address:jettonAddress||null,usdt_registered:!!jettonAddress,
  jetton_status:jettonAddress?"available":"pending",jetton_wallet:jettonAddress||null,
  jetton_master:usdt.jetton_master,balance:usdt.balance_raw,usdt_balance:usdt.balance,decimals:6,stale:false
 });
}

if(action==="sweep_preview"){
 const currency=String(body.currency||"USDT").toUpperCase();
 if(currency!=="USDT")return json({error:"Currency must be USDT"},400);
 const addresses=await ensureBicycleDepositAddresses(userId,true,true);
 const sourceAddress=String(addresses.owner_address||addresses.TON||"").trim();
 const registeredJetton=normalizeTonAddress(String(addresses.USDT_JETTON||""));
 if(!sourceAddress||!registeredJetton)return json({success:false,ownership_verified:false,registered:false,error:"A registered TON owner and USDT Jetton wallet are required"},409);
 const preview=await bicycleFetch("/v1/admin/sweep-preview","POST",{currency:"USDT",source_address:sourceAddress},30_000);
 const derivedJetton=normalizeTonAddress(String(preview?.jetton_wallet_address||""));
 const ownershipVerified=preview?.success===true&&preview?.registered===true&&!!derivedJetton&&derivedJetton===registeredJetton;
 if(!ownershipVerified)return json({success:false,ownership_verified:false,registered:preview?.registered===true,jetton_wallet_address:preview?.jetton_wallet_address||null,error:"Bicycle derived Jetton wallet does not match the registered USDT Jetton wallet"},409);
 return json({success:true,currency:"USDT",source_address:sourceAddress,ownership_verified:true,registered:true,jetton_wallet_address:derivedJetton,source_jetton_wallet:derivedJetton,usdt_balance_raw:String(preview.usdt_balance??"0"),sweepable_usdt_raw:String(preview.sweepable_usdt??"0"),ton_fee_balance_nano:String(preview.ton_fee_balance??"0"),ton_fee_reserve_nano:String(preview.ton_fee_reserve??"0"),fee_ready:preview.fee_ready===true,status:String(preview.status||"verification_failed")});
}
if(action==="sync_balance"){
 const results:any[]=[];
 const addresses=await ensureBicycleDepositAddresses(userId,true,false);

 for(const currency of["TON","USDT"] as const){
 const depositAddress=String(addresses[currency]||"").trim();
 if(!depositAddress)throw new Error("No registered "+currency+" deposit address is available");

 if(currency==="TON"){
 const ton=await getTonBalance(depositAddress);

 const snapshot=await saveBalanceSnapshot(
 userId,
 "TON",
 depositAddress,
 ton.balance,
 ton.balance_raw
 );

 results.push(snapshot);
 }else{
 const usdt=await getUsdtBalance(String(addresses.owner_address||depositAddress));
 const jettonAddress=String(addresses.USDT_JETTON||"").trim();
 if(usdt.jetton_wallet&&jettonAddress&&usdt.jetton_wallet!==jettonAddress)throw new Error("Bicycle USDT Jetton wallet does not match the on-chain Jetton wallet");
 const snapshot=await saveBalanceSnapshot(userId,"USDT",String(addresses.owner_address||depositAddress),usdt.balance,usdt.balance_raw);
 results.push({...snapshot,jetton_wallet:jettonAddress||null,jetton_status:jettonAddress?"available":"pending",jetton_master:usdt.jetton_master});
 }
 }

 return json({
 success:true,
 balances:results
 });
 }

 if(action==="create_sell_order"){
 const currency=String(
 body.currency||""
 ).toUpperCase();

 const amount=Number(body.amount);
 const price=Number(body.price);

 const paymentMethod=String(
 body.payment_method||""
 ).trim();

 if(!["TON","USDT"].includes(currency))
 return json({
 error:"Currency must be TON or USDT"
 },400);

 if(!Number.isFinite(amount)||amount<=0)
 return json({
 error:"Invalid amount"
 },400);

 if(!Number.isFinite(price)||price<=0)
 return json({
 error:"Invalid price"
 },400);

 if(!paymentMethod)
 return json({
 error:"Payment method is required"
 },400);

 const pair=String(body.trading_pair||((currency+"_"+String(body.fiat_currency||"ETB")))).toUpperCase();
 await ensureBicycleDepositAddresses(userId);

 const{data:address,error:addressError}=await supabase
 .from("bicycle_deposit_addresses")
 .select("address")
 .eq("user_id",userId)
 .eq("currency",currency)
 .maybeSingle();

 if(addressError)throw addressError;

 if(!address?.address)
 return json({
 error:`No Bicycle ${currency} address found`
 },400);

 let bicycleBalance=0;

 if(currency==="TON"){
 const ton=await getTonBalance(address.address);
 bicycleBalance=ton.balance;
 }else{
 const usdt=await getUsdtBalance(address.address);
 bicycleBalance=usdt.balance;
 }

 const{data:lockedData,error:lockedError}=await supabase.rpc("get_p2p_locked_balance",{p_user_id:userId,p_currency:currency});if(lockedError)throw lockedError;const locked=Math.max(0,Number(lockedData||0));const available=Math.max(0,bicycleBalance-locked);if(amount>available)
 return json({
 error:`Insufficient ${currency} balance`,
 currency,
 bicycle_balance:bicycleBalance,
 locked_balance:locked,
 available_balance:available,
 requested_amount:amount
 },400);

 const{data:profile,error:profileError}=await supabase
 .from("profiles")
 .select("username")
 .eq("id",userId)
 .maybeSingle();

 if(profileError)throw profileError;

 if(!profile?.username)
 return json({
 error:"User must have a username before creating a P2P order"
 },400);

 const{data:order,error:orderError}=await supabase
 .from("p2p_orders")
 .insert({
 user_id:userId,
 username:profile.username,
 order_type:"sell",
 pair,
 amount,
 remaining_amount:amount,
 price,
 payment_method:paymentMethod,
 status:"open", payment_time_limit:body.payment_time_limit==null?null:Number(body.payment_time_limit), min_amount:body.min_amount==null||body.min_amount===""?null:Number(body.min_amount), max_amount:body.max_amount==null||body.max_amount===""?null:Number(body.max_amount), eligibility:body.eligibility==null||String(body.eligibility).trim()===""?null:String(body.eligibility).trim()
 })
 .select()
 .single();

 if(orderError)throw orderError;

 return json({
 success:true,
 order,
 currency,
 bicycle_balance:bicycleBalance,
 locked_balance:locked+amount,
 available_balance:Math.max(
 0,
 bicycleBalance-locked-amount
 )
 });
 }

 if(
 action==="deposit_history"||
 action==="deposit_income"||
 action==="income"
 ){
 const currency=String(
 body.currency||""
 ).toUpperCase();

 const limit=Number(body.limit??100);
 const offset=Number(body.offset??0);

 if(!["TON","USDT"].includes(currency))
 return json({
 error:"Currency must be TON or USDT"
 },400);

 if(
 !Number.isInteger(limit)||
 limit<1||
 limit>1000
 )
 return json({
 error:"Invalid limit"
 },400);

 if(
 !Number.isInteger(offset)||
 offset<0
 )
 return json({
 error:"Invalid offset"
 },400);

 const endpoint=
 action==="deposit_history"
 ?"/v1/deposit/history"
 :action==="deposit_income"
 ?"/v1/deposit/income"
 :"/v1/income";

 return json(
 await bicycleFetch(
 `${endpoint}?user_id=${encodeURIComponent(userId)}&currency=${encodeURIComponent(currency)}&limit=${limit}&offset=${offset}`
 )
 );
 }

 if(action==="withdrawal_status"){
 const queryId=String(body.query_id||"").trim();
 if(!queryId)return json({error:"Missing query_id"},400);
 const{data:row,error}=await supabase.from("bicycle_withdrawals").select("*").eq("user_id",userId).eq("query_id",queryId).maybeSingle();
 if(error)throw error;
 if(!row)return json({error:"Withdrawal not found"},404);
 const{data:sweep}=row.sweep_query_id
  ?await supabase.from("bicycle_sweep_requests").select("id,query_id,status,error,bicycle_response,updated_at").eq("user_id",userId).eq("query_id",row.sweep_query_id).maybeSingle()
  :{data:null};
 const savedStatus=String(row.status||"").toLowerCase();
 const savedResponse=row.bicycle_response||{};
 const returnedMessageHash=String(savedResponse.message_hash||"").replace(/^0x/i,"").trim();
 const messageHash=isTonMessageHash(returnedMessageHash)?returnedMessageHash:null;
 const canonicalAccepted=savedResponse.success===true&&savedResponse.submitted===true&&
  savedResponse.confirmation_status==="broadcast"&&!!messageHash;
 const displayStatus=canonicalAccepted?"success":(savedStatus==="success"||savedStatus==="broadcast"?"broadcast_unknown":savedStatus);
 return json({success:canonicalAccepted,accepted:canonicalAccepted,submitted:canonicalAccepted,status:displayStatus,confirmation_status:canonicalAccepted?"broadcast":displayStatus,admin_review_required:!canonicalAccepted,query_id:queryId,transaction_hash:row.final_tx_hash||null,transaction_hash_missing:!row.final_tx_hash,message_hash:messageHash,tonviewer_url:tonViewerUrl({transaction_hash:row.final_tx_hash,message_hash:messageHash}),error:row.error||null,local:row,sweep:sweep||null});
}
if(action==="transfer"){
 const currency=String(body.currency||"").toUpperCase();
 const recipientUsername=String(body.recipient_username||"").trim().replace(/^@/,"");
 const numericAmount=Number(body.amount);
 const queryId=String(body.query_id||crypto.randomUUID());
 if(!["TON","USDT"].includes(currency))return json({error:"Currency must be TON or USDT"},400);
 if(!recipientUsername||recipientUsername.length>50)return json({error:"Enter a valid recipient username"},400);
 const scale=currency==="TON"?1_000_000_000:1_000_000,decimals=currency==="TON"?9:6;
 if(!Number.isFinite(numericAmount)||numericAmount<=0||Math.abs(numericAmount*scale-Math.round(numericAmount*scale))>1e-6)return json({error:"Transfer amount must be positive and use "+decimals+" decimal places or fewer",currency},400);
 const{data:existing,error:existingError}=await supabase.from("bicycle_withdrawals").select("*").eq("user_id",userId).eq("query_id",queryId).maybeSingle();
 if(existingError)throw existingError;
 if(existing)return json({...existing,already_submitted:true},202);
 const{data:recipientProfile,error:recipientProfileError}=await supabase.from("profiles").select("id,username").ilike("username",recipientUsername).maybeSingle();
 if(recipientProfileError)throw recipientProfileError;
 if(!recipientProfile?.id)return json({error:"P2P Social username not found"},404);
 const recipientUserId=String(recipientProfile.id||"").trim();
 if(recipientUserId===userId)return json({error:"You cannot transfer to your own username"},400);
 await ensureBicycleDepositAddresses(userId);
 await ensureBicycleDepositAddresses(recipientUserId);
 const{data:recipientWallet,error:recipientWalletError}=await supabase.from("bicycle_deposit_addresses").select("address").eq("user_id",recipientUserId).eq("currency",currency).maybeSingle();
 if(recipientWalletError)throw recipientWalletError;
 const destination=String(recipientWallet?.address||"").trim();
 if(!destination||!normalizeTonAddress(destination))return json({error:"Recipient has no valid saved "+currency+" wallet address"},409);
 const{data:senderProfile,error:senderProfileError}=await supabase.from("profiles").select("username").eq("id",userId).maybeSingle();
 if(senderProfileError)throw senderProfileError;
 const senderUsername=String(senderProfile?.username||"").trim().replace(/^@/,"").toLowerCase();
 if(!senderUsername)return json({error:"Your P2P Social username is not linked to your wallet"},409);
 const{data:depositAddress,error:depositAddressError}=await supabase.from("bicycle_deposit_addresses").select("address").eq("user_id",userId).eq("currency",currency).maybeSingle();
 if(depositAddressError)throw depositAddressError;
 const senderAddress=String(depositAddress?.address||"").trim();
 if(!senderAddress||!normalizeTonAddress(senderAddress))return json({error:"No valid personal "+currency+" wallet is registered"},409);
 if(normalizeTonAddress(destination)===normalizeTonAddress(senderAddress))return json({error:"Source and destination wallet addresses cannot be the same"},400);
 const[live,lockedResult]=await Promise.all([currency==="TON"?getTonBalance(senderAddress):getUsdtBalance(senderAddress),supabase.rpc("get_p2p_locked_balance",{p_user_id:userId,p_currency:currency})]);
 if(lockedResult.error)throw lockedResult.error;
 const locked=Math.max(0,Number(lockedResult.data||0)),available=Math.max(0,Number(live.balance||0)-locked-(currency==="TON"?0.05:0));
 if(numericAmount>available)return json({error:"Insufficient available "+currency+" balance after P2P reservations",blockchain_balance:live.balance,locked_balance:locked,available_balance:available,requested_amount:numericAmount},400);
 const{data:transfer,error:insertError}=await supabase.from("bicycle_withdrawals").insert({user_id:userId,query_id:queryId,currency,amount:numericAmount,destination,status:"processing",flow_type:"transfer"}).select().single();
 if(insertError){if(insertError.code==="23505"){const{data:duplicate}=await supabase.from("bicycle_withdrawals").select("*").eq("user_id",userId).eq("query_id",queryId).maybeSingle();if(duplicate)return json({...duplicate,already_submitted:true,retry_blocked:true},202);}throw insertError;}
 let bicycle:any=null;
 try{
  const endpoint=currency==="USDT"?"/v1/withdrawal/direct-usdt":"/v1/withdrawal/direct-ton";
  const dispatchStarted=Date.now();
  bicycle=await bicycleFetch(endpoint,"POST",{user_id:userId,username:senderUsername,source_address:senderAddress,query_id:queryId,currency,amount:Math.round(numericAmount*scale),destination,comment:"",binary_comment:""});
  if(!broadcastAcknowledged(bicycle)){
   const e=new Error(String(bicycle?.error||bicycle?.message||"Bicycle did not explicitly acknowledge the transfer broadcast."));
   (e as any).bicycleResponse=bicycle;
   throw e;
  }
  const hash=transactionHash(bicycle),bicycleId=bicycle?.ID||bicycle?.id||null;
  const messageHash=externalMessageHash(bicycle);
  const{error:updateError}=await supabase.from("bicycle_withdrawals").update({bicycle_id:bicycleId,final_tx_hash:hash,message_hash:messageHash,bicycle_response:bicycle,status:"broadcast",error:null,updated_at:new Date().toISOString()}).eq("id",transfer.id);
  if(updateError)throw updateError;
  console.info("[transfer] broadcast acknowledged",{query_id:queryId,currency,elapsed_ms:Date.now()-dispatchStarted,transaction_hash:hash,message_hash:messageHash});
  return json({success:true,accepted:true,submitted:true,status:"broadcast",confirmation_status:"broadcast",broadcast_only:true,confirmation:"not_checked",query_id:queryId,withdrawal_id:transfer.id,currency,amount:numericAmount,destination,transaction_hash:hash,transaction_hash_missing:!hash,message_hash:messageHash,bicycle_response:bicycle,retry_blocked:true,message:"Bicycle acknowledged the broadcast. No blockchain confirmation, finality wait, polling or background tracking was performed."},202);
 }catch(error){
  const definite=definitiveBroadcastFailure(error),message=error instanceof Error?error.message:String(error);
  const status=definite?"failed":"broadcast_unknown";
  const recordedError=definite?message:uncertainBroadcastMessage(currency,"internal transfer");
  const{error:updateError}=await supabase.from("bicycle_withdrawals").update({status,error:recordedError,message_hash:externalMessageHash(bicycle||(error as any)?.bicycleResponse),bicycle_response:bicycleEvidence||(error as any)?.bicycleResponse||null,updated_at:new Date().toISOString()}).eq("id",transfer.id);
  if(updateError)console.error("[transfer] could not persist dispatch result",queryId,updateError);
  console.error("[transfer] synchronous broadcast result",queryId,status,message);
  return json({success:false,accepted:false,status,broadcast_only:true,confirmation:"not_checked",query_id:queryId,withdrawal_id:transfer.id,retry_blocked:true,error:recordedError,bicycle_response:bicycle||(error as any)?.bicycleResponse||null,message:definite?"Bicycle rejected the transfer before broadcast acceptance.":"The broadcast outcome is uncertain. Keep the original query_id blocked and inspect that same request before any retry."},definite?502:202);
 }
}
if(action==="sweep_status"){
 const queryId=String(body.query_id||"").trim();
 if(!queryId)return json({error:"Missing query_id"},400);
 const{data:row,error}=await supabase.from("bicycle_sweep_requests").select("id,currency,amount,source_address,destination_address,query_id,status,error,bicycle_response,created_at,updated_at").eq("user_id",userId).eq("query_id",queryId).maybeSingle();
 if(error)throw error;
 if(!row)return json({error:"Sweep request not found"},404);
 return json(row);
}
if(action==="sweep_to_main"){
 const currency=String(body.currency||"").toUpperCase(),amount=Number(body.amount),queryId=String(body.query_id||"");
 if(!["TON","USDT"].includes(currency))return json({error:"Currency must be TON or USDT"},400);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryId))return json({error:"A valid original query_id is required"},400);
 const scale=currency==="TON"?1_000_000_000:1_000_000,decimals=currency==="TON"?9:6;
 if(!Number.isFinite(amount)||amount<=0||Math.abs(amount*scale-Math.round(amount*scale))>1e-6)return json({error:"Sweep amount must be positive and use "+decimals+" decimal places or fewer"},400);
 const{data:existing,error:existingError}=await supabase.from("bicycle_sweep_requests").select("*").eq("user_id",userId).eq("query_id",queryId).maybeSingle();
 if(existingError)throw existingError;
 if(existing)return json({...existing,retry_blocked:true,already_recorded:true},202);
 const addresses=await ensureBicycleDepositAddresses(userId);
 const{data:wallet,error:walletError}=await supabase.from("bicycle_deposit_addresses").select("address,jetton_wallet_address").eq("user_id",userId).eq("currency",currency).maybeSingle();
 if(walletError)throw walletError;
 const sourceAddress=String(wallet?.address||"").trim();
 if(!sourceAddress||!normalizeTonAddress(sourceAddress))return json({error:"No valid registered "+currency+" owner address found"},409);
 const sourceJettonAddress=currency==="USDT"?String(wallet?.jetton_wallet_address||addresses?.USDT_JETTON||"").trim():"";
 if(currency==="USDT"&&(!normalizeTonAddress(sourceJettonAddress)||normalizeTonAddress(sourceJettonAddress)===normalizeTonAddress(sourceAddress)))return json({error:"A verified USDT Jetton wallet is required. The TON owner address cannot be used as the Jetton source."},409);
 const sourceForDuplicate=currency==="USDT"?normalizeTonAddress(sourceJettonAddress):normalizeTonAddress(sourceAddress);
 const{data:uncertainPrior,error:uncertainPriorError}=await supabase.from("bicycle_sweep_requests").select("*").eq("user_id",userId).eq("currency",currency).eq("amount",amount).eq("source_address",sourceForDuplicate).in("status",["broadcast_unknown","processing"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
 if(uncertainPriorError)throw uncertainPriorError;
 if(uncertainPrior)return json({...uncertainPrior,already_recorded:true,retry_blocked:true,message:"A matching sweep already has an unresolved outcome. Inspect its original query_id before any new sweep."},202);
 const[live,lockedResult,adminLocksResult,tonFeeBalance]=await Promise.all([
  currency==="TON"?getTonBalance(sourceAddress):getUsdtBalance(sourceAddress),
  supabase.rpc("get_p2p_locked_balance",{p_user_id:userId,p_currency:currency}),
  supabase.from("admin_wallet_amount_locks").select("remaining_amount").eq("user_id",userId).eq("currency",currency).in("status",["locked","partially_unlocked"]),
  currency==="USDT"?getTonBalance(sourceAddress):Promise.resolve(null)
 ]);
 if(lockedResult.error)throw lockedResult.error;
 if(adminLocksResult.error)throw adminLocksResult.error;
 const adminLocked=Math.max(0,(adminLocksResult.data||[]).reduce((total:any,row:any)=>total+Math.max(0,Number(row.remaining_amount||0)),0));
 if(currency==="USDT"){
  const liveJetton=normalizeTonAddress(String(live.jetton_wallet||""));
  const registeredJetton=normalizeTonAddress(sourceJettonAddress);
  if(!liveJetton||!registeredJetton||liveJetton!==registeredJetton)return json({error:"Registered USDT Jetton wallet does not match the live on-chain Jetton wallet. No sweep was submitted."},409);
  if(Number(tonFeeBalance?.balance||0)<0.05)return json({error:"Insufficient TON gas reserve in the source owner wallet. At least 0.05 TON is required before USDT sweep.",ton_fee_balance:Number(tonFeeBalance?.balance||0),required_ton_reserve:0.05},400);
 }
 const locked=Math.max(0,Number(lockedResult.data||0)),feeReserve=currency==="TON"?0.05:0,available=Math.max(0,Number(live.balance||0)-locked-adminLocked-feeReserve);
 if(amount>available)return json({error:"Insufficient available "+currency+" balance for main-wallet sweep",blockchain_balance:live.balance,locked_balance:locked,admin_locked_balance:adminLocked,fee_reserve:feeReserve,available_balance:available,requested_amount:amount},400);
 let processorReadiness:any;
 try{processorReadiness=await bicycleReadiness()}catch(error){return json({success:false,status:"processor_not_ready",error:error instanceof Error?error.message:String(error),no_transaction_submitted:true},503)}
 const{data:created,error:insertError}=await supabase.from("bicycle_sweep_requests").insert({user_id:userId,requested_by:userId,currency,amount,source_address:currency==="USDT"?sourceJettonAddress:sourceAddress,destination_address:"BICYCLE_MAIN_WALLET",query_id:queryId,status:"processing"}).select().single();
 if(insertError){if(insertError.code==="23505"){const{data:duplicate}=await supabase.from("bicycle_sweep_requests").select("*").eq("user_id",userId).eq("query_id",queryId).maybeSingle();if(duplicate)return json({...duplicate,retry_blocked:true},202);}throw insertError;}
 let bicycle:any=null;
 let bicycleRequest:any=null;
 let bicycleEvidence:any=null;
 try{
  const bicycleAmount=amount.toFixed(decimals).replace(/\.?0+$/,"");
  const path=currency==="USDT"?"/v1/admin/usdt-sweep-to-main":"/v1/admin/sweep-to-main";
  bicycleRequest={query_id:queryId,source_address:currency==="USDT"?friendlyTonAddress(sourceJettonAddress):sourceAddress,currency,amount:bicycleAmount};
  bicycle=await bicycleFetch(path,"POST",bicycleRequest);
  bicycleEvidence={...bicycle,bicycle_request:bicycleRequest};
  if(!broadcastAcknowledged(bicycle))throw Object.assign(new Error(String(bicycle?.error||bicycle?.message||"Bicycle did not return explicit broadcast acceptance.")),{bicycleResponse:bicycle,definitive:true});
  const txHash=transactionHash(bicycle);
  const{error:updateError}=await supabase.from("bicycle_sweep_requests").update({status:"broadcast",bicycle_response:bicycleEvidence,error:null,destination_address:String(bicycle?.destination_address||bicycle?.destination||"BICYCLE_MAIN_WALLET"),updated_at:new Date().toISOString()}).eq("id",created.id);
  if(updateError)throw updateError;
  return json({success:true,accepted:true,submitted:true,status:"broadcast",confirmation_status:"broadcast",query_id:queryId,sweep_id:created.id,currency,amount,source_address:sourceAddress,source_jetton_wallet:sourceJettonAddress||null,transaction_hash:txHash,transaction_hash_missing:!txHash,message_hash:externalMessageHash(bicycle),bicycle_response:bicycleEvidence,bicycle_request:bicycleRequest,confirmation:"not_checked",processor_readiness:processorReadiness,retry_blocked:true,message:"Bicycle acknowledged the sweep broadcast. No blockchain confirmation was awaited."},202);
 }catch(error){
  const httpStatus=Number((error as any)?.status||0);
  const definite=definitiveBroadcastFailure(error);
  const status=definite?"failed":"broadcast_unknown";
  const message=definite?(error instanceof Error?error.message:String(error)):uncertainBroadcastMessage(currency,"sweep");
  await supabase.from("bicycle_sweep_requests").update({status,error:message,bicycle_response:bicycleEvidence||(error as any)?.bicycleResponse||null,updated_at:new Date().toISOString()}).eq("id",created.id);
  return json({success:false,accepted:false,submitted:definite?false:null,status,confirmation_status:status,query_id:queryId,sweep_id:created.id,retry_blocked:true,error:message,bicycle_response:bicycleEvidence||(error as any)?.bicycleResponse||null,bicycle_request:bicycleRequest,processor_readiness:processorReadiness,message:"Inspect the original query_id before any retry. No duplicate sweep will be submitted."},definite?502:202);
 }
}
if(action==="withdrawal"){
 const currency=String(body.currency||"").toUpperCase();
 const destination=String(body.destination||"").trim();
 const queryId=String(body.query_id||"").trim();
 const amountText=String(body.amount??"").trim();
 if(!["TON","USDT"].includes(currency))return json({error:"Currency must be TON or USDT"},400);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryId))return json({error:"A valid original query_id is required"},400);
 if(!/^(?:[A-Za-z0-9_-]{48}|-1:[0-9a-fA-F]{64}|0:[0-9a-fA-F]{64})$/.test(destination))return json({error:"Enter a valid TON destination address"},400);
 const decimals=currency==="TON"?9:6;
 const scale=currency==="TON"?1_000_000_000:1_000_000;
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(amountText))return json({error:"Enter a valid decimal amount using digits and a dot (example: 0.20).",currency},400);
 const[wholePart,fractionPart=""]=amountText.split(".");
 if(fractionPart.length>decimals)return json({error:currency+" supports a maximum of "+decimals+" decimal places",currency,maximum_decimals:decimals},400);
 const numericAmount=Number(amountText);
 if(!Number.isFinite(numericAmount)||numericAmount<=0)return json({error:"Withdrawal amount must be greater than zero",minimum_amount:0,currency},400);
 const rawAmountBig=BigInt(wholePart||"0")*BigInt(scale)+BigInt((fractionPart+"0".repeat(decimals)).slice(0,decimals)||"0");
 if(rawAmountBig<=0n)return json({error:"Withdrawal amount must be greater than zero",minimum_amount:0,currency},400);
 if(rawAmountBig>BigInt(Number.MAX_SAFE_INTEGER))return json({error:currency+" amount is too large"},400);
 const rawAmount=Number(rawAmountBig);

 const[globalPolicyResult,userPolicyResult]=await Promise.all([
  supabase.from("admin_wallet_policy").select("*").eq("id",true).maybeSingle(),
  supabase.from("admin_user_wallet_policy").select("*").eq("user_id",userId).maybeSingle()
 ]);
 if(globalPolicyResult.error||userPolicyResult.error)throw globalPolicyResult.error||userPolicyResult.error;
 const globalPolicy=globalPolicyResult.data||{},userPolicy=userPolicyResult.data||{};
 const policyValue=(key:string)=>userPolicy[key]!==null&&userPolicy[key]!==undefined?userPolicy[key]:(globalPolicy[key]??0);
 const feePercent=Number(policyValue("withdrawal_fee_percent"));
 const fixedFee=Number(policyValue(currency==="TON"?"withdrawal_fixed_ton":"withdrawal_fixed_usdt"));
 // Admin suspension is not applied to user withdrawals.
 if(!Number.isFinite(feePercent)||feePercent<0||feePercent>100||!Number.isFinite(fixedFee)||fixedFee<0)return json({error:"Invalid admin withdrawal fee configuration"},503);
 const feeRaw=Math.round((numericAmount*feePercent/100+fixedFee)*scale);
 if(!Number.isSafeInteger(feeRaw)||feeRaw<0)return json({error:"Withdrawal fee is outside supported precision"},400);
 const feeAmount=feeRaw/scale;
 const totalDebitRaw=rawAmount+feeRaw;
 if(!Number.isSafeInteger(totalDebitRaw))return json({error:"Total withdrawal debit is too large"},400);
 const totalDebit=totalDebitRaw/scale;


 const{data:existing,error:existingError}=await supabase.from("bicycle_withdrawals").select("*").eq("user_id",userId).eq("query_id",queryId).maybeSingle();
 if(existingError)throw existingError;
 if(existing){
  let existingRow:any=existing;
  const initialStatus=String(existingRow.status||"broadcast").toLowerCase();
  const ageMs=Date.now()-new Date(existingRow.updated_at||existingRow.created_at||0).getTime();
  // A processing row with no response after three minutes is an interrupted request,
  // not an active broadcast. Preserve it as unknown and block all duplicate payouts.
  if(initialStatus==="processing"&&Number.isFinite(ageMs)&&ageMs>180000){
   const staleMessage="The withdrawal request has no saved broadcast receipt after the request timed out. Its outcome is unknown; keep the original query_id blocked and reconcile before any retry.";
   const{data:staleRow,error:staleError}=await supabase.from("bicycle_withdrawals")
    .update({status:"broadcast_unknown",error:staleMessage,updated_at:new Date().toISOString()})
    .eq("id",existingRow.id).eq("status","processing").select("*").maybeSingle();
   if(staleError)throw staleError;
   if(staleRow)existingRow=staleRow;
   else{
    const{data:latestRow,error:latestError}=await supabase.from("bicycle_withdrawals").select("*").eq("id",existingRow.id).maybeSingle();
    if(latestError)throw latestError;
    if(latestRow)existingRow=latestRow;
   }
   if(existingRow.status==="broadcast_unknown"&&existingRow.sweep_query_id){
    await supabase.from("bicycle_sweep_requests")
     .update({status:"broadcast_unknown",error:staleMessage,updated_at:new Date().toISOString()})
     .eq("user_id",userId).eq("query_id",existingRow.sweep_query_id).eq("status","processing");
   }
  }
  const sweepHash=String(existingRow.sweep_tx_hash||"").trim()||null;
  const finalHash=String(existingRow.final_tx_hash||"").trim()||null;
  const{data:storedSweep}=existingRow.sweep_query_id
   ?await supabase.from("bicycle_sweep_requests").select("id,query_id,status,error,bicycle_response,updated_at").eq("user_id",userId).eq("query_id",existingRow.sweep_query_id).maybeSingle()
   :{data:null};
  const existingStatus=String(existingRow.status||"broadcast").toLowerCase();
  const savedMessageHash=externalMessageHash(existingRow.bicycle_response)||externalMessageHash(existingRow)||null;
  const canonicalExistingAccepted=["success","broadcast","completed"].includes(existingStatus)&&!!savedMessageHash;
  const responseStatus=canonicalExistingAccepted?"success":existingStatus;
  return json({success:canonicalExistingAccepted,accepted:canonicalExistingAccepted,submitted:canonicalExistingAccepted,
   status:responseStatus,confirmation_status:canonicalExistingAccepted?"broadcast":responseStatus,
   already_submitted:true,query_id:queryId,currency:existingRow.currency,
   amount:existingRow.amount,destination:existingRow.destination,destination_address:existingRow.destination,
   transaction_hash:finalHash,transaction_hash_missing:!finalHash,message_hash:savedMessageHash,
   admin_review_required:!canonicalExistingAccepted&&(["broadcast_unknown","broadcast_partial","processing","pending"].includes(responseStatus)||existingStatus==="broadcast"||(existingStatus==="failed"&&!!existingRow.sweep_query_id)),
   error:canonicalExistingAccepted?null:(existingRow.error||"The saved withdrawal does not contain verifiable broadcast evidence. Admin review is required; do not retry."),
   destination_tonviewer_url:existingStatus==="broadcast"&&existingRow.destination?"https://tonviewer.com/"+encodeURIComponent(String(existingRow.destination)):null,
   message:canonicalExistingAccepted?"The original request was already accepted for broadcast. Do not create a duplicate request.":"This query ID already exists but its saved broadcast evidence is incomplete. Keep the original request ID and do not create a duplicate request.",
   sweep_status:storedSweep?.status||null
  },202);
 }
 const{data:unresolvedWithdrawal,error:unresolvedWithdrawalError}=await supabase.from("bicycle_withdrawals").select("*").eq("user_id",userId).eq("currency",currency).eq("destination",destination).eq("amount",numericAmount).in("status",["processing","broadcast_unknown","broadcast_partial"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
 if(unresolvedWithdrawalError)throw unresolvedWithdrawalError;
 if(unresolvedWithdrawal)return json({success:false,status:unresolvedWithdrawal.status,already_submitted:true,admin_review_required:true,query_id:unresolvedWithdrawal.query_id,error:unresolvedWithdrawal.error,message:"A matching withdrawal has an unresolved or partial broadcast. Admin must reconcile its original request."},202);

 const sweepQueryId=queryId+":sweep";
 // Link the sweep ID on the withdrawal row immediately, before any external broadcast.
 const{data:withdrawal,error:insertError}=await supabase.from("bicycle_withdrawals").insert({
  user_id:userId,query_id:queryId,currency,amount:numericAmount,destination,
  status:"processing",flow_type:"withdrawal",
  fee_percent:feePercent,fee_amount:feeAmount,fixed_fee_ton:currency==="TON"?fixedFee:0,sweep_amount:totalDebit,
  sweep_query_id:sweepQueryId
 }).select().single();
 if(insertError)throw insertError;


 // Read the user's source wallet and protect P2P-locked funds plus TON sweep gas.
 let {data:walletRows,error:walletRowsError}=await supabase.from("bicycle_deposit_addresses")
  .select("currency,address,jetton_wallet_address").eq("user_id",userId).in("currency",["TON","USDT"]);
 if(walletRowsError){
  const reason="Could not read registered withdrawal wallets: "+walletRowsError.message;
  await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
  return json({success:false,status:"failed",query_id:queryId,error:reason,no_transaction_submitted:true},502);
 }
 let tonWallet=(walletRows||[]).find((x:any)=>String(x.currency||"").toUpperCase()==="TON")||null;
 let usdtWallet=(walletRows||[]).find((x:any)=>String(x.currency||"").toUpperCase()==="USDT")||null;
 const walletNeedsRefresh=currency==="TON"
  ?!tonWallet?.address
  :(!usdtWallet?.address||!normalizeTonAddress(String(usdtWallet?.jetton_wallet_address||"")));
 if(walletNeedsRefresh){
  try{
   await ensureBicycleDepositAddresses(userId);
  }catch(walletError){
   const reason="Could not prepare registered "+currency+" withdrawal wallet: "+(walletError instanceof Error?walletError.message:String(walletError));
   await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
   return json({success:false,status:"failed",query_id:queryId,error:reason,no_transaction_submitted:true},502);
  }
  const refreshed=await supabase.from("bicycle_deposit_addresses")
   .select("currency,address,jetton_wallet_address").eq("user_id",userId).in("currency",["TON","USDT"]);
  if(refreshed.error){
   const reason="Could not reload registered withdrawal wallets: "+refreshed.error.message;
   await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
   return json({success:false,status:"failed",query_id:queryId,error:reason,no_transaction_submitted:true},502);
  }
  walletRows=refreshed.data||[];
  tonWallet=walletRows.find((x:any)=>String(x.currency||"").toUpperCase()==="TON")||null;
  usdtWallet=walletRows.find((x:any)=>String(x.currency||"").toUpperCase()==="USDT")||null;
 }
 const tonOwner=normalizeTonAddress(String(tonWallet?.address||""));
 const usdtOwner=normalizeTonAddress(String(usdtWallet?.address||""));
 const sourceOwner=currency==="USDT"?usdtOwner:tonOwner;
 if(!sourceOwner){
  const reason="No valid registered "+currency+" owner address is available for this withdrawal.";
  await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
  return json({success:false,status:"failed",query_id:queryId,error:reason,no_transaction_submitted:true},409);
 }
 const sourceAddress=currency==="USDT"?String(usdtWallet?.address||"").trim():String(tonWallet?.address||"").trim();
 if(!sourceAddress){
  const reason="No registered "+currency+" source address is available for the sweep";
  await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
  return json({success:false,status:"failed",query_id:queryId,error:reason,no_transaction_submitted:true},404);
 }
 const sourceJettonAddress=currency==="USDT"?String(usdtWallet?.jetton_wallet_address||"").trim():"";
 if(currency==="USDT"&&(!normalizeTonAddress(sourceJettonAddress)||normalizeTonAddress(sourceJettonAddress)===normalizeTonAddress(sourceAddress))){
  const reason="A verified USDT Jetton wallet is required for this account. The TON owner address cannot be used as the USDT sweep source.";
  await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
  return json({success:false,status:"failed",query_id:queryId,error:reason,no_transaction_submitted:true},409);
 }
 const{data:sweepRow,error:sweepInsertError}=await supabase.from("bicycle_sweep_requests").insert({
  user_id:userId,requested_by:userId,currency,amount:totalDebit,
  source_address:currency==="USDT"?sourceJettonAddress:sourceAddress,destination_address:"BICYCLE_MAIN_WALLET",
  query_id:sweepQueryId,status:"processing",request_origin:"withdrawal"
 }).select().single();
 if(sweepInsertError){
  await supabase.from("bicycle_withdrawals").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
  console.error("[withdrawal] sweep request insert failed",sweepInsertError);
  return json({success:false,status:"failed",query_id:queryId,sweep_query_id:sweepQueryId,
   error:"Could not create the source-to-main sweep request: "+sweepInsertError.message},502);
 }


 let processorReadiness:any;
 try{
  processorReadiness=await bicycleReadiness();
 }catch(error){
  const reason=error instanceof Error?error.message:String(error);
  await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
  await supabase.from("bicycle_sweep_requests").update({status:"failed",error:reason,bicycle_response:{stage:"processor_readiness",error:reason,no_transaction_submitted:true},updated_at:new Date().toISOString()}).eq("id",sweepRow.id);
  console.error("[withdrawal] processor readiness failed",queryId,reason);
  return json({success:false,accepted:false,submitted:false,status:"failed",query_id:queryId,sweep_query_id:sweepQueryId,error:reason,no_transaction_submitted:true},503);
 }

 let sweepAttempted=false;
 try{
  console.info("[withdrawal] synchronous dispatch started",{query_id:queryId,currency,sweep_query_id:sweepQueryId});
   const[live,lockedResult,adminLocksResult,tonFeeBalance]=await Promise.all([
  currency==="TON"?getTonBalance(sourceAddress):getUsdtBalance(sourceAddress),
  supabase.rpc("get_p2p_locked_balance",{p_user_id:userId,p_currency:currency}),
  supabase.from("admin_wallet_amount_locks").select("remaining_amount").eq("user_id",userId).eq("currency",currency).in("status",["locked","partially_unlocked"]),
  currency==="USDT"?getTonBalance(sourceAddress):Promise.resolve(null)
 ]);
 if(lockedResult.error)throw lockedResult.error;
 if(adminLocksResult.error)throw adminLocksResult.error;
 const lockedAdmin=(adminLocksResult.data||[]).reduce((total:any,row:any)=>total+Math.max(0,Number(row.remaining_amount||0)),0);
 if(currency==="USDT"){
  const liveJetton=normalizeTonAddress(String(live.jetton_wallet||""));
  const registeredJetton=normalizeTonAddress(sourceJettonAddress);
  if(!liveJetton||!registeredJetton||liveJetton!==registeredJetton){
   throw new Error("Registered USDT Jetton wallet does not match the live on-chain Jetton wallet for this TON owner.");
  }
  if(Number(tonFeeBalance?.balance||0)<0.05){
   throw new Error("Insufficient TON gas reserve in the source owner wallet. At least 0.05 TON is required before USDT sweep.");
  }
 }
 const locked=Math.max(0,Number(lockedResult.data||0));
 const feeReserve=currency==="TON"?0.05:0;
 const available=Math.max(0,Number(live.balance||0)-locked-lockedAdmin-feeReserve);
 console.info("[withdrawal] live balance checked",{query_id:queryId,currency,live_balance:Number(live.balance||0),locked_balance:locked,admin_locked_balance:lockedAdmin,available_balance:available,requested_debit:totalDebit});
 if(totalDebit>available){
 const reason="Insufficient available "+currency+" balance after P2P locks, admin locks, withdrawal fee, and network reserve";
 await supabase.from("bicycle_withdrawals").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",withdrawal.id);
 await supabase.from("bicycle_sweep_requests").update({status:"failed",error:reason,updated_at:new Date().toISOString()}).eq("id",sweepRow.id);
 console.warn("[withdrawal] rejected before sweep",reason,{available,requested_debit:totalDebit});
 return json({success:false,accepted:false,status:"failed",query_id:queryId,sweep_query_id:sweepQueryId,
  currency,requested_amount:numericAmount,total_debit:totalDebit,blockchain_balance:Number(live.balance||0),
  locked_balance:locked,admin_locked_balance:lockedAdmin,fee_reserve:feeReserve,available_balance:available,
  error:reason,no_transaction_submitted:true,
  message:"Withdrawal was rejected before any sweep or payout broadcast. Correct the available balance and submit a new request."},400);
}
   sweepAttempted=true;
   let sweepResponse:any=null;
 let sweepRequest:any=null;
 let sweepEvidence:any=null;
 let sweepHash:string|null=null;
 let sweepMessageHash:string|null=null;
 try{
  const formattedSweep=totalDebit.toFixed(decimals).replace(/\.?0+$/,"");
  // Bicycle address parsing requires a valid friendly TON address; retain the raw Jetton address only in P2P Social records.
  const sweepEndpoint=currency==="USDT"?"/v1/admin/usdt-sweep-to-main":"/v1/admin/sweep-to-main";
  const sweepStarted=Date.now();
  console.info("[withdrawal] source-to-main broadcast starting",{query_id:queryId,currency,endpoint:sweepEndpoint,amount:formattedSweep});
  sweepRequest={query_id:sweepQueryId,source_address:currency==="USDT"?friendlyTonAddress(sourceJettonAddress):sourceAddress,currency,amount:formattedSweep};
  sweepResponse=await bicycleFetch(sweepEndpoint,"POST",sweepRequest);
  sweepEvidence={...sweepResponse,bicycle_request:sweepRequest};
  console.info("[withdrawal] source-to-main broadcast response",{query_id:queryId,currency,elapsed_ms:Date.now()-sweepStarted,submitted:sweepResponse?.submitted,broadcast:sweepResponse?.broadcast,transaction_hash:transactionHash(sweepResponse)});
  if(!broadcastAcknowledged(sweepResponse)){
   const rejected=new Error(String(sweepResponse?.error||sweepResponse?.message||"Bicycle did not acknowledge the "+currency+" source-to-main broadcast"));
   (rejected as any).bicycleResponse=sweepResponse;
   throw rejected;
  }
  if(currency==="USDT"){
   const returnedJetton=normalizeTonAddress(String(sweepResponse?.jetton_wallet_address||""));
   const registeredJetton=normalizeTonAddress(sourceJettonAddress);
   if(!returnedJetton||!registeredJetton||returnedJetton!==registeredJetton){
    const mismatch=new Error("Bicycle broadcast Jetton wallet does not match the registered source Jetton wallet.");
    (mismatch as any).bicycleResponse=sweepResponse;
    (mismatch as any).definitive=true;
    throw mismatch;
   }
  }
  sweepHash=transactionHash(sweepResponse);
  sweepMessageHash=externalMessageHash(sweepResponse);
  const sweepStatus=transactionStatus(sweepResponse);
  const{error:updateSweepError}=await supabase.from("bicycle_sweep_requests").update({
   status:sweepStatus,bicycle_response:sweepEvidence,error:null,
   destination_address:String(sweepResponse?.destination_address||sweepResponse?.destination||"BICYCLE_MAIN_WALLET"),
   updated_at:new Date().toISOString()
  }).eq("id",sweepRow.id);
  if(updateSweepError)throw updateSweepError;
  const{error:linkError}=await supabase.from("bicycle_withdrawals").update({
   sweep_query_id:sweepQueryId,sweep_tx_hash:sweepHash,status:"processing",
   error:null,
   updated_at:new Date().toISOString()
  }).eq("id",withdrawal.id);
  if(linkError)throw linkError;
 }catch(error){
  const definite=definitiveBroadcastFailure(error);
  const message=error instanceof Error?error.message:String(error);
  const status=definite?"failed":"broadcast_unknown";
  const recordedError=definite?message:"Source-to-main broadcast response could not be verified: "+message;
  await supabase.from("bicycle_sweep_requests").update({
   status,error:recordedError,bicycle_response:sweepResponse?{...sweepResponse,bicycle_request:(error as any)?.bicycleResponse?.request_body||null}:(error as any)?.bicycleResponse||null,updated_at:new Date().toISOString()
  }).eq("id",sweepRow.id);
  const failedSweepResponse=sweepResponse||(error as any)?.bicycleResponse||null;
  await supabase.from("bicycle_withdrawals").update({
   sweep_query_id:sweepQueryId,sweep_tx_hash:sweepHash,status,error:recordedError,
   bicycle_response:failedSweepResponse,
   updated_at:new Date().toISOString()
  }).eq("id",withdrawal.id);
  console.error("[withdrawal] source-to-main outcome",status,message,sweepResponse);
  return json({success:false,accepted:false,submitted:definite?false:null,confirmation_status:status,status,query_id:queryId,sweep_query_id:sweepQueryId,
   error:recordedError,bicycle_response:failedSweepResponse,admin_review_required:!definite,processor_readiness:processorReadiness,
   message:definite?"The source-to-main sweep was rejected. No destination payout was submitted.":"Source sweep outcome is uncertain. No destination payout was submitted. Admin must reconcile the original query_id."},definite?502:202);
 }

 // Only start the main-wallet payout after Bicycle acknowledges the source-to-main sweep.
 const withdrawalPath=currency==="USDT"?"/v1/withdrawal/direct-usdt":"/v1/withdrawal/direct-ton";
 let payoutResponse:any=null;
 let payoutEvidence:any=null;
 try{
  const payoutStarted=Date.now();
  // The TON direct-withdrawal handler consumes nanoTON (integer units); USDT consumes token units.
  // Include the authenticated owner ID because Bicycle resolves the registered TON signer by user_id.
  const payoutRequest={user_id:userId,query_id:queryId,currency,amount:currency==="TON"?rawAmount:numericAmount.toFixed(decimals).replace(/\.?0+$/,""),destination,comment:"",binary_comment:""};
  payoutResponse=await bicycleFetch(withdrawalPath,"POST",payoutRequest);
  payoutEvidence={...payoutResponse,bicycle_request:payoutRequest};
  console.log("[withdrawal] main-wallet payout response ms",Date.now()-payoutStarted);
  if(!broadcastAcknowledged(payoutResponse)){
   const rejected=new Error(String(payoutResponse?.error||payoutResponse?.message||"Bicycle did not acknowledge the main-wallet "+currency+" payout broadcast"));
   (rejected as any).bicycleResponse=payoutResponse;
   throw rejected;
  }
 }catch(error){
  const definite=definitiveBroadcastFailure(error);
  const message=error instanceof Error?error.message:String(error);
  const status=definite?"failed":"broadcast_unknown";
  const recordedError=definite?message:"Payout broadcast response could not be verified: "+message;
  await supabase.from("bicycle_withdrawals").update({
   sweep_query_id:sweepQueryId,sweep_tx_hash:sweepHash,status,error:recordedError,
   message_hash:externalMessageHash(payoutResponse||(error as any)?.bicycleResponse),bicycle_response:payoutEvidence||(error as any)?.bicycleResponse||null,
   updated_at:new Date().toISOString()
  }).eq("id",withdrawal.id);
  console.error("[withdrawal] payout outcome",status,message);
  return json({success:false,accepted:false,submitted:definite?false:null,status,confirmation_status:status,query_id:queryId,
   sweep_status:"broadcast",sweep_confirmation_status:"broadcast",sweep_transaction_hash:sweepHash,
   sweep_message_hash:sweepMessageHash,sweep_tonviewer_url:tonViewerUrl({message_hash:sweepMessageHash}),sweep_response:sweepEvidence,bicycle_response:payoutEvidence||(error as any)?.bicycleResponse||null,
   withdrawal_error:recordedError,admin_review_required:true,processor_readiness:processorReadiness,
   message:definite?"The destination payout was rejected after the source sweep. Admin review is required before recovery.":"Destination payout outcome is uncertain. Admin must reconcile the original query_id."},202);
 }

 const finalHash=transactionHash(payoutResponse);
 const bicycleId=payoutResponse?.ID||payoutResponse?.id||null;
 const finalStatus="success";
 const finalMessageHash=externalMessageHash(payoutResponse);
 const{error:updateWithdrawalError}=await supabase.from("bicycle_withdrawals").update({
  bicycle_id:bicycleId,sweep_query_id:sweepQueryId,sweep_tx_hash:sweepHash,
  final_tx_hash:finalHash,message_hash:finalMessageHash,bicycle_response:payoutEvidence,status:finalStatus,updated_at:new Date().toISOString()
 }).eq("id",withdrawal.id);
 if(updateWithdrawalError)throw updateWithdrawalError;

 return json({success:true,accepted:true,submitted:true,status:"success",confirmation_status:"broadcast",broadcast_only:true,query_id:queryId,withdrawal_id:withdrawal.id,
  currency,amount:numericAmount,destination,destination_tonviewer_url:"https://tonviewer.com/"+encodeURIComponent(destination),
  sweep_status:"broadcast",sweep_confirmation_status:"broadcast",sweep_transaction_hash:sweepHash,
  sweep_message_hash:sweepMessageHash,sweep_tonviewer_url:tonViewerUrl({message_hash:sweepMessageHash}),sweep_response:sweepEvidence,
  transaction_hash:finalHash,transaction_hash_missing:!finalHash,message_hash:finalMessageHash,bicycle_response:payoutEvidence,
  fee_percent:feePercent,fee_amount:feeAmount,fixed_fee_ton:currency==="TON"?fixedFee:0,total_debit:totalDebit,
  confirmation:"not_checked",admin_review_required:false,
  message:"Bicycle acknowledged the source sweep and final destination payout for broadcast. No on-chain confirmation wait was performed."});
 }catch(error){
  const message=error instanceof Error?error.message:String(error);
  const payoutAccepted=broadcastAcknowledged(payoutResponse);
  const status=payoutAccepted?"success":sweepAttempted?"broadcast_unknown":"failed";
  const recordedError=payoutAccepted?null:(sweepAttempted?"Withdrawal broadcast response could not be verified: "+message:message);
  await supabase.from("bicycle_withdrawals").update({
   status,error:recordedError,sweep_query_id:sweepQueryId,sweep_tx_hash:sweepHash,
   final_tx_hash:transactionHash(payoutResponse),message_hash:externalMessageHash(payoutResponse),
   bicycle_response:payoutEvidence||(error as any)?.bicycleResponse||null,updated_at:new Date().toISOString()
  }).eq("id",withdrawal.id);
  // Do not downgrade a source sweep whose broadcast was already acknowledged.
  if(!sweepResponse||!broadcastAcknowledged(sweepResponse)){
   await supabase.from("bicycle_sweep_requests").update({
    status:sweepAttempted?"broadcast_unknown":"failed",error:recordedError||message,
    bicycle_response:sweepEvidence||(error as any)?.bicycleResponse||null,updated_at:new Date().toISOString()
   }).eq("id",sweepRow.id).eq("status","processing");
  }
  console.error("[withdrawal] synchronous dispatch error",status,message);
  return json({success:payoutAccepted,accepted:payoutAccepted,submitted:payoutAccepted?true:sweepAttempted?null:false,
   status,confirmation_status:payoutAccepted?"broadcast":status,admin_review_required:!payoutAccepted&&sweepAttempted,
   query_id:queryId,sweep_query_id:sweepQueryId,sweep_status:sweepResponse&&broadcastAcknowledged(sweepResponse)?"broadcast":status,
   sweep_message_hash:sweepMessageHash,sweep_response:sweepEvidence,bicycle_response:payoutEvidence||(error as any)?.bicycleResponse||null,
   message_hash:externalMessageHash(payoutResponse),error:recordedError,
   message:payoutAccepted?"Bicycle acknowledged the destination payout broadcast; its response is included for reconciliation.":"Inspect the original request. No duplicate payout or sweep will be submitted."},payoutAccepted||sweepAttempted?202:502);
 }

}

 return json({error:"Unsupported action"},400);

 }catch(error){
 console.error(error);

 return json({
 error:
 error instanceof Error
 ?error.message
 :"Unknown error"
 },500);
 }
 });