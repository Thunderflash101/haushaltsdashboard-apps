import {assignIncoming} from './public/assignments.mjs';
import {ownIbans,choices,summary,collect,eligible,invalidSession,applyTradeCash} from './lib/linked.mjs';
import {checkConsent} from './lib/bank-diagnostics.mjs';
import {validSymbol,quote} from './lib/quotes.mjs';
import {notifications} from './lib/notifications.mjs';
import http from 'node:http';
import {bankSnapshot} from './public/forecast.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {readJson,writeJson,validState} from './lib/storage.mjs';
import {normalizeConnection,publicConnection} from './lib/configuration.mjs';
import {EnableBanking,parseKey,equalSecret,pendingAuthorization,consumeAuthorization,accountKey,convertTransactions,reconcile} from './lib/banking.mjs';

const APP=path.dirname(fileURLToPath(import.meta.url));
const clone=structuredClone;
export function createApp({dataDir=process.env.DATA_DIR||'/data',fetcher=fetch,supervisorToken=process.env.SUPERVISOR_TOKEN,now=()=>Date.now(),allowedIngress=['172.30.32.2'],seedPath=path.join(APP,'seed.json')}={}) {
  fs.mkdirSync(dataDir,{recursive:true,mode:0o700});
  const vaultFile=path.join(dataDir,'private.json'),dbFile=path.join(dataDir,'dashboard.json');
  let vault=readJson(vaultFile,{bridgeSecret:randomBytes(32).toString('hex'),owner:null,allowedUsers:[],settings:{autoSync:true,intervalHours:12,historyDays:90},session:null,migrationConfirmed:false});
  vault.bankManagers??=[];
  vault.additional??=[];vault.quotes??=[];
  for(const link of vault.additional)applyTradeCash(link.name,link,now());
  writeJson(vaultFile,vault);
  if(vault.connection)vault.connection=normalizeConnection(vault.connection);
  const seed=JSON.parse(fs.readFileSync(seedPath,'utf8'));
  let db=readJson(dbFile,{revision:1,state:{version:1,joern:seed.joern,bettina:null,basis:'yes',fixed:seed.fixed,bookings:seed.bookings,categories:[],rules:[],incomes:{},budgets:{},reserves:[],bankReview:[],bankDismissed:[]}});
  if(!validState(db.state))throw new Error('Die Datenbank enthält kein gültiges Dashboard.');
  writeJson(dbFile,db);
  let syncing=false,bankCache=[],lastAttempt=0,stopped=false;
  const persistVault=()=>writeJson(vaultFile,vault);
  const push=notifications({vault,persist:persistVault,getState:()=>db.state,now,fetcher,token:supervisorToken});
  function commit(state) {
    if(!validState(state))throw new Error('Ungültige Dashboard-Daten.');
    const day=new Date(now()).toISOString().slice(0,10),backups=path.join(dataDir,'snapshots');fs.mkdirSync(backups,{recursive:true,mode:0o700});
    const before=path.join(backups,day+'.json');if(!fs.existsSync(before))writeJson(before,db);
    const old=fs.readdirSync(backups).filter(x=>/^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort();for(const f of old.slice(0,-7))fs.unlinkSync(path.join(backups,f));
    const next={revision:db.revision+1,state};writeJson(dbFile,next);db=next;return db.revision;
  }
  const connection=()=>{if(!vault.connection)throw fail('Bitte zuerst Application ID, Rücksprungadresse und Haushaltskonto konfigurieren.');return vault.connection;};
  const bank=()=>{if(!vault.pem)throw new Error('Bitte zuerst den privaten PEM-Schlüssel hinterlegen.');return new EnableBanking(vault.pem,connection().applicationId,fetcher);};
  const fail=(message,status=400)=>Object.assign(new Error(message),{httpStatus:status});
  async function banks() {
    const r=await bank().request('/aspsps');
    if(!Array.isArray(r.aspsps))throw fail('Unerwartete Bankenliste.');
    bankCache=r.aspsps.filter(b=>b.country==='DE'&&b.psu_types?.includes('personal'));
    return bankCache;
  }
  let exchanging=false,managing=false,quoting=false;
  const canBank=id=>id===vault.owner||(vault.allowedUsers.includes(id)&&vault.bankManagers.includes(id));
  const ownsStage=who=>who.owner||!!vault.staged&&vault.staged.startedBy===who.id;
  const connectionFor=who=>who.owner?publicConnection(vault.connection):{expectedAccount:vault.connection?.expectedAccount||''};
  function canRunBankAction(who,route,input){
    if(!canBank(who.id))return false;
    if(['/api/auth','/api/accounts','/api/sync'].includes(route))return true;
    if(route!=='/api/additional')return false;
    return input.action==='sync'||(['select','cancel'].includes(input.action)&&ownsStage(who));
  }
  async function saveAccess(ids,managers){
    // Removing access also clears the delegated role. Adding the same user
    // again must never restore a previous grant implicitly.
    const bankManagers=managers.filter(id=>ids.includes(id)&&id!==vault.owner);
    const lostGrant=stage=>stage?.startedBy&&stage.startedBy!==vault.owner&&!bankManagers.includes(stage.startedBy);
    const next={...vault,allowedUsers:ids,bankManagers};
    if(lostGrant(next.pending))delete next.pending;
    let discarded;
    if(lostGrant(next.staged)){
      discarded=next.staged.session_id;
      delete next.staged;
    }
    // Keep the shared vault reference, but publish grants only after the write succeeds.
    writeJson(vaultFile,next);
    vault.allowedUsers=ids;
    vault.bankManagers=bankManagers;
    if(!next.pending)delete vault.pending;
    if(!next.staged)delete vault.staged;
    return {ok:true,revoked:await revoke(discarded)};
  }
  const portfolio=(withDiagnostics=false)=>({autoSync:vault.settings.autoSync,intervalHours:vault.settings.intervalHours,accounts:summary(vault,now(),withDiagnostics),quotes:vault.quotes});
  const busy=()=>{if(exchanging||managing)throw fail('Bitte den laufenden Freigabevorgang abwarten.',409);};
  async function revoke(id){
    if(!id)return;
    const active=[vault.session,vault.staged,...vault.additional].some(x=>x?.session_id===id);
    if(!active)try{await bank().request('/sessions/'+encodeURIComponent(id),{method:'DELETE'});}
    catch{return false;}
    return true;
  }
  async function syncExtra(link,manual=false){
    if(syncing||managing)throw fail('Ein Bankabruf läuft bereits.',409);
    if(!vault.migrationConfirmed)throw fail('Bitte die Datenübernahme bestätigen.');
    if(invalidSession(link)||Date.parse(link.validUntil)<=now())throw fail('Die Bankfreigabe ist nicht mehr gültig. Bitte „Erneuern“ wählen.');
    if(now()-(link.lastAttempt||0)<60000)throw fail('Bitte eine Minute bis zum nächsten Abruf warten.',429);
    syncing=true;
    try{
      link.lastAttempt=now();persistVault();
      const client=bank();
      const update=await collect(client,link,vault,now());
      if(manual)await checkConsent(client,link,update.report);
      Object.assign(link,update);persistVault();return update.result;
    }catch(error){delete link.report;link.error=safeError(error);persistVault();throw error;}
    finally{syncing=false;}
  }
  async function editExtra(input){
    busy();
    if(syncing)throw fail('Ein Bankabruf läuft. Bitte kurz warten.',409);
    const stage=vault.staged,link=vault.additional.find(x=>x.id===input.id);
    let old,selected;
    if(input.action==='select'||input.action==='cancel'){
      if(!stage||stage.id!==input.id)throw fail('Bitte die neue Kontowahl prüfen.',409);
      if(input.action==='select'){
        if(Date.parse(stage.validUntil)<=now())throw fail('Die Bankfreigabe ist abgelaufen. Bitte Auswahl abbrechen und neu verbinden.');
        if(input.share!==true||!choices(vault).accounts.some(a=>a.uid===input.uid))throw fail('Bitte ein verfügbares EUR-Konto wählen und die Freigabe bestätigen.');
        const account=stage.accounts.find(a=>a.uid===input.uid);
        const next={session_id:stage.session_id,validUntil:stage.validUntil,account,name:stage.name};
        if(stage.renew){
          const current=vault.additional.find(x=>x.id===stage.renew);
          old=current.session_id;selected=Object.assign(current,next,{error:null,lastAttempt:0,report:null});
        }else{
          selected={...next,id:stage.id,rows:[],included:input.include===true};
          vault.additional.push(selected);
        }
      }else old=stage.session_id;
      delete vault.staged;
    }else{
      if(!link)throw fail('Bitte die Kontoliste aktualisieren.',409);
      if(input.action==='sync')return syncExtra(link,true);
      if(input.action==='include'&&typeof input.include==='boolean')link.included=input.include;
      else if(input.action==='remove'){
        if(vault.staged?.renew===link.id||vault.pending?.renew===link.id&&vault.pending.expires>now())throw fail('Bitte die Erneuerung zuerst abschließen.',409);
        old=link.session_id;vault.additional=vault.additional.filter(x=>x!==link);
      }else throw fail('Ungültige Kontoaktion.');
    }
    persistVault();
    managing=true;
    let revoked;
    try{revoked=await revoke(old);}finally{managing=false;}
    // A failed first read never rolls back the consent or asks for a second one.
    let firstRead;
    if(selected&&vault.settings.autoSync&&vault.migrationConfirmed)
      firstRead=await syncExtra(selected).catch(()=>({balanceUpdated:false,transactionsUpdated:false}));
    return {ok:true,revoked,firstRead};
  }
  async function editQuote({symbol,action}){
    if(quoting)throw fail('Bitte den Kursabruf abwarten.',409);
    if(!validSymbol(symbol))throw fail('Ungültiges Börsenkürzel. Beispiel EUNL.DE.');
    const current=vault.quotes.find(q=>q.symbol===symbol);
    if(action==='remove'&&current){
      vault.quotes=vault.quotes.filter(q=>q!==current);persistVault();return {ok:true};
    }
    if(action!=='refresh'||!current&&vault.quotes.length>=40)throw fail('Bitte höchstens 40 Kurse aktivieren.');
    if(current&&now()-current.attempt<60000)throw fail('Bitte eine Minute bis zum nächsten Kursabruf warten.',429);
    quoting=true;
    try{
      const latest=await quote(fetcher,symbol,now());
      if(current&&latest.date<current.date)throw Error();
      if(current)Object.assign(current,latest);else vault.quotes.push(latest);
      persistVault();return latest;
    }catch{
      if(current){current.failed=true;current.attempt=now();persistVault();}
      throw fail('Kein aktueller EUR-Kurs verfügbar. Kürzel prüfen oder später erneut versuchen.',502);
    }finally{quoting=false;}
  }
  async function sync({force=false,from:customFrom}={}) {
    if(syncing||managing)throw fail('Ein Bankabruf läuft bereits.',409);
    if(!vault.migrationConfirmed)throw fail('Bitte zuerst die Übernahme deiner bestehenden Dashboard-Daten bestätigen.');
    if(!vault.session?.session_id)throw fail('Bitte zuerst die Bankverbindung freigeben.');
    if(!vault.selectedAccounts?.length)throw fail('Bitte mindestens ein Konto auswählen.');
    if(vault.session.validUntil && +new Date(vault.session.validUntil)<=now())throw fail('Die Bankfreigabe ist abgelaufen. Bitte erneut verbinden.');
    if(now()-(vault.lastAttempt||0)<60000)throw fail('Bitte mindestens eine Minute bis zum nächsten Bankabruf warten.',429);
    syncing=true;vault.lastAttempt=now();lastAttempt=now();persistVault();
    try {
      const accounts=vault.session.accounts.filter(a=>vault.selectedAccounts.includes(a.uid));
      const until=new Date(now()).toISOString().slice(0,10),incoming=[],balances=[],stats={pending:0,foreign:0};
      for(const account of accounts) {
        const previous=vault.lastSyncByAccount?.[account.uid];
        const from=customFrom||new Date(previous?+new Date(previous)-14*86400000:now()-vault.settings.historyDays*86400000).toISOString().slice(0,10);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!Number.isFinite(+new Date(from))||from>until)throw fail('Ungültiges Startdatum.');
        const tx=await bank().transactions(account.uid,from,until);
        const converted=convertTransactions(tx,account,ownIbans(vault));incoming.push(...converted.converted);stats.pending+=converted.stats.pending;stats.foreign+=converted.stats.foreign;
        try {const b=await bank().request(`/accounts/${encodeURIComponent(account.uid)}/balances`);balances.push({uid:account.uid,balances:b.balances||[]});}
        catch {balances.push({uid:account.uid,error:'Kontostand derzeit nicht verfügbar'});}
      }
      // Await all pages/accounts first. Read the latest db after network waits.
      const state=clone(db.state),result={...reconcile(state,incoming,connection().expectedAccount),...stats};
      state.bankImportAt=new Date(now()).toISOString();commit(state);
      vault.lastSync=state.bankImportAt;vault.lastResult=result;vault.lastError=null;vault.balances=balances;
      vault.lastSyncByAccount||={};for(const a of accounts)vault.lastSyncByAccount[a.uid]=vault.lastSync;
      persistVault();return result;
    } catch(error) {vault.lastError=safeError(error);persistVault();throw error;}
    finally {syncing=false;}
  }
  async function syncAll(){
    busy();
    if(syncing)throw fail('Ein Bankabruf läuft bereits.',409);
    if(!vault.migrationConfirmed)throw fail('Bitte die Datenübernahme bestätigen.');
    const results=[];
    async function read(name,run){
      try{
        const result=await run();
        results.push({name,...result});
      }catch(error){
        results.push({name,error:safeError(error)});
      }
    }
    if(vault.session&&vault.selectedAccounts?.length)await read('Haushaltskonto',async()=>{
      const result=await sync({force:true});
      return {...result,transactionsUpdated:true,balanceUpdated:!!bankSnapshot(vault)};
    });
    for(const link of [...vault.additional]){
      if(vault.additional.includes(link))await read(link.name,()=>syncExtra(link,true));
    }
    if(!results.length)throw fail('Bitte zuerst ein Bankkonto verbinden und auswählen.');
    return {results};
  }
  async function callback(input) {
    busy();
    let pending,newId;
    try {pending=consumeAuthorization(vault,input,now());}
    finally {persistVault();}
    exchanging=true;
    try {
      const session=await bank().request('/sessions',{method:'POST',body:{code:input.code}});
      newId=session.session_id;
      if(!session.session_id||!Array.isArray(session.accounts)||!session.accounts.length)throw fail('Keine freigegebenen Konten. Bitte die im Control Panel verknüpften Konten prüfen.');
      const accounts=[];
      for(const a of session.accounts) {
        // POST /sessions normally returns full account resources. Resolve if a bank omits them.
        let account=a;
        if(!account.account_id?.iban&&(!pending.extra||!account.identification_hash))account={...a,...await bank().request(`/accounts/${encodeURIComponent(a.uid)}/details`)};
        accounts.push(account);
      }
      if(pending.startedBy&&!canBank(pending.startedBy))throw fail('Kein Zugriff auf die Bankverwaltung.',403);
      const next={session_id:newId,accounts,validUntil:session.access?.valid_until||pending.validUntil};
      if([vault.session,...vault.additional].some(x=>x?.session_id===newId))throw fail('Die Bank hat keine eigenständige Freigabe geliefert.');
      if(pending.extra){
        vault.staged={...next,startedBy:pending.startedBy,id:randomBytes(12).toString('hex'),name:pending.aspsp.name,renew:pending.renew};
        persistVault();return {ok:true};
      }
      if(!accounts.some(a=>eligible(a)&&a.account_id?.iban&&accountKey(a)===connection().expectedAccount))
        throw fail('Das Konto passt nicht zur Haushalts-IBAN. Für weitere Banken „Zusatzkonto“ wählen.');
      if(syncing)throw fail('Ein Bankabruf läuft. Bitte danach erneut freigeben.',409);
      const oldSession=vault.session?.session_id;
      vault.session=next;
      vault.selectedAccounts=[];vault.lastSyncByAccount={};vault.balances=[];vault.lastError=null;persistVault();
      await revoke(oldSession);
      return {ok:true};
    } catch(error) {
      await revoke(newId);
      if(!pending.extra&&error.httpStatus!==403){vault.lastError=safeError(error);persistVault();}
      throw error;
    }finally{exchanging=false;}
  }
  function safeError(error) {
    if(error.name==='TimeoutError'||error.name==='AbortError')return 'Der Bankabruf hat zu lange gedauert. Bitte später erneut versuchen.';
    if(error.code && /^[A-Z_]+$/.test(error.code))return error.message;
    // Never return upstream response bodies, request headers, URLs with auth codes, or a key.
    const known=['Bitte','Ein Bankabruf','Die Bank','Keine freigegebenen','Ungültige','Unerwartet','Wiederholter','Zu viele','Umsatz','Buchungs','Konto ohne','Ein privater','Die Datei','Die Rücksprung','Die Anwendung','Das Konto','Nur EUR','Keine Bank','Kein'];
    return known.some(s=>String(error.message).startsWith(s))?error.message:'Der Vorgang ist fehlgeschlagen. Verbindung und Einstellungen prüfen.';
  }
  function reply(res,status,value,type='application/json; charset=utf-8') {
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"});res.end(type.startsWith('application/json')?JSON.stringify(value):value);
  }
  async function body(req,limit=20*1024*1024) {
    if(!String(req.headers['content-type']||'').startsWith('application/json'))throw fail('Bitte JSON-Daten senden.',415);
    let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>limit)throw fail('Die Datei ist zu groß.',413);chunks.push(c);}
    try {return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch {throw fail('Ungültige JSON-Daten.');}
  }
  function user(req) {
    const ip=req.socket.remoteAddress?.replace(/^::ffff:/,'');
    if(!allowedIngress.includes(ip))throw fail('Kein Zugriff außerhalb von Home Assistant Ingress.',403);
    const id=req.headers['x-remote-user-id'];
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw fail('Keine bestätigte Home-Assistant-Benutzerkennung. Bitte die App direkt über Home Assistant öffnen.',403);
    if(!vault.owner){vault.owner=id;persistVault();}
    if(id!==vault.owner&&!vault.allowedUsers.includes(id))throw fail('Kein Zugriff für diesen Home-Assistant-Benutzer. Der Besitzer kann deine Benutzerkennung freigeben: '+id,403);
    return {id,owner:id===vault.owner,canBank:canBank(id)};
  }
  const ingress=http.createServer(async(req,res)=>{
    try {
      const who=user(req),url=new URL(req.url,'http://ingress'),route=url.pathname;
      if(req.method==='GET') {
        if(route==='/api/dashboard')return reply(res,200,{...db,owner:who.owner,canBank:who.canBank,connection:connectionFor(who),forecastBank:bankSnapshot(vault),portfolio:portfolio(),
          bankNotice:{failed:!!vault.lastError,validUntil:vault.session?.validUntil||null}});
        if(route==='/api/ledger'){
          const link=vault.additional.find(x=>x.id===url.searchParams.get('id'));
          if(!link)throw fail('Kein verbundenes Konto gefunden.',404);
          return reply(res,200,link.rows.map(({id,...row})=>row));
        }
        if(route==='/api/revision')return reply(res,200,{revision:db.revision});
        if(route==='/api/status'){
          const config=connectionFor(who);
          const accounts=(vault.session?.accounts||[]).filter(a=>who.owner||
            who.canBank&&accountKey(a)===config.expectedAccount);
          return reply(res,200,{
            version:'0.26.0',owner:who.owner,canBank:who.canBank,currentUser:who.id,
            allowedUsers:who.owner?vault.allowedUsers:undefined,bankManagers:who.owner?vault.bankManagers:undefined,
            portfolio:who.canBank?portfolio(true):undefined,staged:who.canBank&&ownsStage(who)?choices(vault):undefined,
            pending:who.canBank&&vault.pending?.expires>now(),push:who.owner?push.status():undefined,
            people:db.state.people||{first:'Person 1',second:'Person 2'},
            connection:config,applicationId:config.applicationId,redirect:config.redirectUrl,
            keyStored:!!vault.pem,keyVerified:!!vault.keyVerified,bridgeSecret:who.owner?vault.bridgeSecret:undefined,
            bridgeConfirmed:who.owner?vault.bridgeConfirmed||null:undefined,migrationConfirmed:vault.migrationConfirmed,
            settings:vault.settings,syncing,lastSync:vault.lastSync||null,lastError:vault.lastError||null,lastResult:vault.lastResult||null,
            accounts:accounts.map(a=>({uid:a.uid,iban:a.account_id?.iban||'',name:a.name||a.details||'',currency:a.currency||'EUR',selected:vault.selectedAccounts?.includes(a.uid)||false})),
            validUntil:vault.session?.validUntil||null,connected:!!vault.session,balances:who.canBank?vault.balances||[]:[],reviews:db.state.bankReview||[]
          });
        }
        if(route==='/api/banks'){
          if(!who.canBank)throw fail('Kein Zugriff auf die Bankverwaltung.',403);
          return reply(res,200,(await banks()).map(b=>({name:b.name,country:b.country,maximum_consent_validity:b.maximum_consent_validity,beta:b.beta})));
        }
        if(route==='/categorization.mjs')return reply(res,200,fs.readFileSync(path.join(APP,'lib','categorization.mjs')),'text/javascript; charset=utf-8');
        const files={'/fixed-history.mjs':'fixed-history.mjs','/fixed-history-ui.mjs':'fixed-history-ui.mjs','/assignments.mjs':'assignments.mjs','/assignments-ui.mjs':'assignments-ui.mjs','/picker.css':'picker.css','/booking-picker.mjs':'booking-picker.mjs','/budget-board.mjs':'budget-board.mjs','/budget-board-ui.mjs':'budget-board-ui.mjs','/budget-board.css':'budget-board.css','/report.mjs':'report.mjs','/report-ui.mjs':'report-ui.mjs','/report.css':'report.css','/wealth.mjs':'wealth.mjs','/wealth-ui.mjs':'wealth-ui.mjs','/wealth.css':'wealth.css','/prices.mjs':'prices.mjs','/prices-ui.mjs':'prices-ui.mjs','/prices.css':'prices.css','/payments.css':'payments.css','/payments.mjs':'payments.mjs','/payments-ui.mjs':'payments-ui.mjs','/series.mjs':'series.mjs','/series-ui.mjs':'series-ui.mjs','/logo-manager.mjs':'logo-manager.mjs','/booking-icons.mjs':'booking-icons.mjs','/booking-art.mjs':'booking-art.mjs','/planning.mjs':'planning.mjs','/planning-ui.mjs':'planning-ui.mjs','/planning.css':'planning.css','/notices.mjs':'notices.mjs','/booking-tools.mjs':'booking-tools.mjs','/management.css':'management.css','/today.mjs':'today.mjs','/today.css':'today.css','/theme.js':'theme.js','/theme.css':'theme.css','/':'index.html','/dashboard.html':'dashboard.html','/settings.js':'settings.js','/finance.mjs':'finance.mjs','/forecast.mjs':'forecast.mjs','/learning.mjs':'learning.mjs','/flexible.mjs':'flexible.mjs','/flexible-ui.mjs':'flexible-ui.mjs','/forecast-ui.mjs':'forecast-ui.mjs','/contracts.mjs':'contracts.mjs','/booking-text.mjs':'booking-text.mjs','/contracts-ui.mjs':'contracts-ui.mjs'};
        if(files[route])return reply(res,200,fs.readFileSync(path.join(APP,'public',files[route])),/\.m?js$/.test(route)?'text/javascript; charset=utf-8':route.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');
        return reply(res,404,{error:'Nicht gefunden.'});
      }
      if(req.method!=='POST'||req.headers['x-haushalt-request']!=='1')throw fail('Nicht erlaubte Anfrage.',403);
      const input=await body(req);
      if(route==='/api/dashboard') {
        if(input.revision!==db.revision)throw fail('Daten wurden auf einem anderen Gerät oder durch den Bankimport geändert. Bitte lokale Änderungen sichern und neu laden.',409);
        if(!validState(input.state))throw fail('Ungültige Sicherung.');
        return reply(res,200,{revision:commit(input.state)});
      }
      if(!who.owner&&!canRunBankAction(who,route,input))throw fail('Kein Zugriff auf diese Einstellung.',403);
      if(route==='/api/additional')return reply(res,200,await editExtra(input));
      if(route==='/api/quote')return reply(res,200,await editQuote(input));
      if(route==='/api/notifications/devices')return reply(res,200,await push.run('devices'));
      if(route==='/api/notifications/test')return reply(res,200,await push.run('test',input));
      if(route==='/api/notifications')return reply(res,200,await push.run('save',input));
      if(route==='/api/people') {
        const people={first:String(input.first||'').trim(),second:String(input.second||'').trim()};
        if(Object.values(people).some(name=>!name||name.length>40))throw fail('Bitte zwei Anzeigenamen mit höchstens 40 Zeichen eintragen.');
        const state=clone(db.state);state.people=people;commit(state);return reply(res,200,{ok:true});
      }
      if(route==='/api/connection') {
        busy();
        if(syncing||vault.pending?.expires>now())throw fail('Bitte einen laufenden Bankabruf oder Freigabeablauf zuerst beenden.',409);
        const next=normalizeConnection(input);
        if(vault.session||vault.staged||vault.additional.length)throw fail('Bitte zuerst alle Bankverbindungen beenden, bevor du deren Konfiguration änderst.',409);
        const old=vault.connection;vault.connection=next;
        if(!old||old.applicationId!==next.applicationId||old.redirectUrl!==next.redirectUrl)vault.keyVerified=false;
        vault.bridgeConfirmed=null;bankCache=[];persistVault();return reply(res,200,{ok:true});
      }
      if(route==='/api/key') {
        if(typeof input.pem!=='string'||input.pem.length>65536)throw fail('Die Datei ist kein gültiger privater Schlüssel.');
        parseKey(input.pem);
        const info=await new EnableBanking(input.pem,connection().applicationId,fetcher).request('/application');
        if(info.kid!==connection().applicationId||info.environment!=='PRODUCTION'||!info.active)throw fail('Die Anwendung ist nicht als aktive Production-Anwendung mit dieser ID registriert.');
        if(!info.redirect_urls?.includes(connection().redirectUrl))throw fail('Die Rücksprungadresse ist bei Enable Banking noch nicht exakt hinterlegt.');
        vault.pem=input.pem;vault.keyVerified=true;persistVault();return reply(res,200,{ok:true});
      }
      if(route==='/api/migration') {if(input.confirmed!==true)throw fail('Bitte die Datenübernahme bestätigen.');vault.migrationConfirmed=true;persistVault();return reply(res,200,{ok:true});}
      if(route==='/api/users') {
        if(!Array.isArray(input.ids)||input.ids.some(id=>typeof id!=='string'||!/^[a-f0-9]{32}$/i.test(id)))throw fail('Ungültige Benutzerkennung.');
        const ids=[...new Set(input.ids.map(id=>id.toLowerCase()))].filter(x=>x!==vault.owner);
        return reply(res,200,await saveAccess(ids,vault.bankManagers));
      }
      if(route==='/api/role'){
        const {id,role}=input;
        if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id)||id===vault.owner||!vault.allowedUsers.includes(id)||
            !['member','bankManager'].includes(role))throw fail('Bitte einen freigegebenen Benutzer und eine gültige Rolle wählen.');
        const managers=vault.bankManagers.filter(current=>current!==id);
        if(role==='bankManager')managers.push(id);
        return reply(res,200,await saveAccess(vault.allowedUsers,managers));
      }
      if(route==='/api/settings') {
        if(typeof input.autoSync!=='boolean'||![12,24].includes(Number(input.intervalHours))||![30,90,180,365].includes(Number(input.historyDays)))throw fail('Ungültige Einstellungen.');
        vault.settings={autoSync:input.autoSync,intervalHours:Number(input.intervalHours),historyDays:Number(input.historyDays)};persistVault();return reply(res,200,{ok:true});
      }
      if(route==='/api/auth') {
        if(!vault.keyVerified)throw fail('Bitte zuerst den Schlüssel prüfen.');
        if(!vault.bridgeConfirmed)throw fail('Bitte zuerst die Rückleitungs-Integration in Home Assistant einrichten.');
        if(!bankCache.length)await banks();
        if(!canBank(who.id))throw fail('Kein Zugriff auf die Bankverwaltung.',403);
        const aspsp=bankCache.find(b=>b.name===input.name&&b.country==='DE');if(!aspsp)throw fail('Keine Bank ausgewählt.');
        if(vault.pending&&vault.pending.expires>now())throw fail('Bitte die bereits gestartete Bankfreigabe abschließen oder nach 15 Minuten erneut starten.',409);
        busy();
        if(vault.staged)throw fail('Bitte zuerst das Zusatzkonto auswählen oder die Auswahl abbrechen.',409);
        const pending=pendingAuthorization(aspsp,now());
        pending.startedBy=who.id;
        if(input.extra===true){
          if(input.renew&&!vault.additional.some(x=>x.id===input.renew&&x.name===aspsp.name))throw fail('Bitte die ursprüngliche Bank auswählen.');
          if(!input.renew&&vault.additional.length>=20)throw fail('Bitte höchstens 20 Zusatzkonten verbinden.');
          pending.extra=true;pending.renew=input.renew||null;
        }
        vault.pending=pending;persistVault();
        try {
          const access={valid_until:pending.validUntil};
          if(pending.extra)Object.assign(access,{balances:true,transactions:true});
          const r=await bank().request('/auth',{method:'POST',body:{access,aspsp:pending.aspsp,state:pending.state,redirect_url:connection().redirectUrl,psu_type:'personal',language:'de'}});
          if(vault.pending!==pending||!canBank(who.id))throw fail('Keine aktive Bankfreigabe.',403);
          const link=new URL(r.url);if(link.protocol!=='https:'||!(link.hostname==='enablebanking.com'||link.hostname.endsWith('.enablebanking.com')))throw fail('Unerwartete Bank-Rückleitung.');
          return reply(res,200,{url:link.href});
        }catch(error){if(vault.pending===pending){delete vault.pending;persistVault();}throw error;}
      }
      if(route==='/api/accounts') {
        const available=vault.session?.accounts||[];
        if(!Array.isArray(input.uids)||input.uids.length<1||input.uids.some(id=>!available.some(a=>a.uid===id&&(a.currency||'EUR')==='EUR')))throw fail('Bitte mindestens ein verfügbares EUR-Konto auswählen.');
        // CSV and budgets always use the household IBAN.
        if(input.uids.length!==1)throw fail('Bitte genau ein Haushaltskonto auswählen.');
        const chosen=available.find(a=>a.uid===input.uids[0]);
        if(String(chosen.account_id?.iban||'').replace(/\s/g,'').toUpperCase()!==connection().expectedAccount)throw fail('Das Konto passt nicht zur IBAN deiner vorhandenen Haushaltsauswertung.');
        vault.selectedAccounts=input.uids;persistVault();return reply(res,200,{ok:true});
      }
      if(route==='/api/sync'&&input.all===true)return reply(res,200,await syncAll());
      if(route==='/api/sync')return reply(res,200,await sync({force:true,from:input.from||undefined}));
      if(route==='/api/review') {
        const state=clone(db.state),index=(state.bankReview||[]).findIndex(r=>r.id===input.id);if(index<0)throw fail('Bitte die aktuelle Prüfliste neu laden.',409);
        const item=state.bankReview[index];
        if(input.action==='add'){assignIncoming(state,[item.booking]);state.bookings.push(item.booking);}
        else if(input.action==='duplicate'){state.bankDismissed||=[];state.bankDismissed.push(item.booking.bankId);}
        else throw fail('Bitte eine gültige Prüfentscheidung wählen.');
        state.bankReview.splice(index,1);commit(state);return reply(res,200,{ok:true});
      }
      if(route==='/api/disconnect') {
        busy();
        if(syncing)throw fail('Ein Bankabruf läuft. Bitte kurz warten.',409);
        managing=true;
        try{
          if(vault.session?.session_id)await bank().request('/sessions/'+encodeURIComponent(vault.session.session_id),{method:'DELETE'});
          vault.session=null;vault.selectedAccounts=[];vault.balances=[];
          if(!vault.pending?.extra)delete vault.pending;
          persistVault();return reply(res,200,{ok:true});
        }finally{managing=false;}
      }
      return reply(res,404,{error:'Nicht gefunden.'});
    }catch(error){reply(res,error.httpStatus||502,{error:safeError(error)});}
  });
  const internal=http.createServer(async(req,res)=>{
    try {
      if(!equalSecret(req.headers.authorization,'Bearer '+vault.bridgeSecret))throw fail('Nicht autorisiert.',401);
      const url=new URL(req.url,'http://internal');
      if(req.method==='GET'&&url.pathname==='/health') {vault.bridgeConfirmed=new Date(now()).toISOString();persistVault();return reply(res,200,{ok:true,webhook:connection().webhook});}
      if(req.method==='POST'&&url.pathname==='/callback')return reply(res,200,await callback(await body(req,32768)));
      return reply(res,404,{error:'Nicht gefunden.'});
    }catch(error){reply(res,error.httpStatus||400,{error:safeError(error)});}
  });
  const syncIfDue=async()=>{
    if(stopped||syncing||exchanging||managing||!vault.settings.autoSync||!vault.migrationConfirmed)return;
    const due=last=>now()-(last||0)>=vault.settings.intervalHours*3600000;
    if(vault.session&&vault.selectedAccounts?.length&&due(Math.max(vault.lastAttempt||0,lastAttempt)))
      await sync().catch(()=>{});
    for(const x of [...vault.additional]){
      if(stopped||syncing||managing||!vault.settings.autoSync)return;
      if(vault.additional.includes(x)&&due(x.lastAttempt)&&!invalidSession(x)&&Date.parse(x.validUntil)>now())await syncExtra(x).catch(()=>{});
    }
  };
  const tick=async()=>{
    if(stopped)return;
    const next=vault.quotes.find(q=>now()-q.attempt>=12*3600000);
    const price=next&&!quoting?editQuote({symbol:next.symbol,action:'refresh'}).catch(()=>{}):null;
    await syncIfDue();
    if(!stopped&&!syncing)await push.tick().catch(()=>{});
    await price;
  };
  const timer=setInterval(tick,60000);timer.unref();
  return {ingress,internal,sync,callback,tick,getDatabase:()=>clone(db),stop:()=>{stopped=true;clearInterval(timer);ingress.close();internal.close();}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {const app=createApp();app.ingress.listen(8099,'0.0.0.0');app.internal.listen(8100,'0.0.0.0');console.log('Haushaltsdashboard bereit. Oberfläche ausschließlich über Home Assistant öffnen.');process.on('SIGTERM',()=>{app.stop();process.exit(0);});}
  catch {console.error('Start fehlgeschlagen. Lokale Datendateien und Sicherungen prüfen. Es wurden keine Daten zurückgesetzt.');process.exit(1);}
}
