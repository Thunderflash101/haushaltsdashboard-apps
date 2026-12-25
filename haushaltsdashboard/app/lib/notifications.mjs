import {createHash} from 'node:crypto';
import {forecast,bankSnapshot} from '../public/forecast.mjs';
import {collectNotices} from '../public/notices.mjs';
import {priceWatch,spendingSignals} from '../public/prices.mjs';

const topics=['bank','budget','contract','price','booking'];
const defaults={enabled:false,device:'',time:'18:00',level:1,topics:topics.slice(0,4)};
const mobile=name=>typeof name==='string'&&/^mobile_app_[a-z0-9_]+$/.test(name);
const berlin=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Europe/Berlin',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit'
});
function localTime(timestamp){
  const {year,month,day,hour,minute}=Object.fromEntries(berlin.formatToParts(timestamp).map(p=>[p.type,p.value]));
  return {day:year+'-'+month+'-'+day,minutes:Number(hour)*60+Number(minute)};
}
const failure=(message,httpStatus=400)=>Object.assign(new Error(message),{httpStatus});

export function digest(state,vault,settings,today,now){
  const account=vault.connection?.expectedAccount||'';
  const bank={failed:!!vault.lastError,validUntil:vault.session?.validUntil};
  const report=forecast(state,bankSnapshot(vault),{today,account});
  const limits=report.flexibleMonths.find(x=>x.key===report.budget.key).rows.filter(r=>r.source==='budget');
  const prices=settings.topics.includes('price')?priceWatch(state,report,account,bank.failed):null;
  if(prices)prices.signals=spendingSignals(report);
  const items=collectNotices(report,state,limits,bank,now,prices)
    .filter(x=>x.level<=settings.level&&settings.topics.includes(x.group));
  // Keep the comparison local. Never interpolate notice text into a push message.
  return items.map(x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'));
}

export function notifications({vault,persist,getState,now,fetcher,token}){
  let busy=false,lastTest=-Infinity;
  const settings=()=>vault.push?.settings||defaults;
  const status=()=>({settings:settings(),lastCheck:vault.push?.lastCheck||null,
    lastSent:vault.push?.lastSent||null,result:vault.push?.result||null});

  async function core(path,payload){
    if(!token)throw failure('Kein Zugriff auf Home Assistant. Bitte die App in Home Assistant aktualisieren und neu starten.',503);
    try{
      const response=await fetcher('http://supervisor/core/api/services'+path,{
        method:payload?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        ...(payload?{body:JSON.stringify(payload)}:{})
      });
      if(!response.ok)throw Error();
      if(payload){await response.body?.cancel();return;}
      const domains=await response.json();
      return Object.keys(domains.find(d=>d.domain==='notify')?.services||{}).filter(mobile).sort();
    }catch{
      throw failure('Bitte die Verbindung zu Home Assistant und die Companion App prüfen.',502);
    }
  }
  async function verify(device){
    if(!mobile(device)||!(await core('')).includes(device))
      throw failure('Bitte Geräte neu laden und ein verfügbares Handy auswählen.');
  }
  async function send(device,message){
    await verify(device);
    await core('/notify/'+device,{title:'Haushaltsdashboard',message});
  }
  async function configure(input){
    const previous=vault.push;
    if(input?.enabled===false){
      vault.push={...vault.push,settings:{...settings(),enabled:false}};
    }else{
      const {enabled,device,time,level,topics:selected}=input||{};
      if(enabled!==true||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||
        ![0,1,2].includes(level)||!Array.isArray(selected)||!selected.length||
        selected.length>topics.length||selected.some(t=>!topics.includes(t)))
        throw failure('Bitte Uhrzeit, Dringlichkeit und mindestens ein Thema wählen.');
      await verify(device);
      const keepHistory=settings().enabled&&settings().device===device;
      vault.push={settings:{enabled,device,time,level,topics:[...new Set(selected)]},
        day:previous?.day,...(keepHistory?{lastSent:previous.lastSent,seen:previous.seen,
          lastCheck:previous.lastCheck,result:previous.result}:{seen:[]})};
    }
    try{persist();}
    catch(error){vault.push=previous;throw error;}
    return status();
  }
  async function run(action,input){
    if(action==='devices')return {devices:await core('')};
    if(busy)throw failure('Bitte kurz warten. Die Benachrichtigungen werden gerade verarbeitet.',409);
    busy=true;
    try{
      if(action==='save')return await configure(input);
      if(action==='test'){
        if(now()-lastTest<30000)throw failure('Bitte vor dem nächsten Test 30 Sekunden warten.',429);
        lastTest=now();
        await send(input?.device,'Testnachricht · Dieses Gerät kann Hinweise empfangen.');
        return {ok:true};
      }
      throw failure('Ungültige Anfrage.');
    }finally{busy=false;}
  }
  async function tick(){
    const config=settings();
    if(busy||!config.enabled)return;
    const timestamp=now(),{day,minutes}=localTime(timestamp);
    const push=vault.push;
    // Allow a short delay for startup or bank sync, never catch up hours later.
    if(push.day===day)return;
    const [hour,minute]=config.time.split(':').map(Number);
    // In spring the clock may jump from 01:59 to 03:00. Run skipped checks at 03:00.
    const skipped=hour===2&&minutes>=180&&minutes<210&&localTime(timestamp-3600000).minutes<120;
    const delay=minutes-(skipped?180:hour*60+minute);
    if(delay<0||delay>=30)return;
    busy=true;
    try{
      const stamp=new Date(timestamp).toISOString();
      // Reserve the day before contacting HA, including for ambiguous timeouts.
      Object.assign(push,{day,lastCheck:stamp,result:'failed'});
      persist();
      push.result='checking';
      const current=digest(getState(),vault,config,day,timestamp);
      const seen=new Set(push.seen);
      if(current.some(id=>!seen.has(id))){
        const count=current.length;
        await send(config.device,(count===1?'1 offener Hinweis':count+' offene Hinweise')+' · Öffne die Hinweiszentrale.');
        push.lastSent=stamp;
        push.result='sent';
      }else push.result=current.length?'unchanged':'empty';
      push.seen=current;
    }catch(error){
      push.result='failed';
      throw error;
    }finally{
      busy=false;
      persist();
    }
  }
  return {status,run,tick};
}
