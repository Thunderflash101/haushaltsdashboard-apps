'use strict';
const $=id=>document.getElementById(id);let first=true,accountsSignature='',reviewsSignature='',status;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n;};
function message(text,error=false){$('message').textContent=text;$('message').hidden=false;$('message').className=error?'error':'';}
async function api(route,data){const r=await fetch('api/'+route,{cache:'no-store',credentials:'same-origin',...(data!==undefined?{method:'POST',headers:{'Content-Type':'application/json','X-Haushalt-Request':'1'},body:JSON.stringify(data)}:{})});const result=await r.json();if(!r.ok)throw Error(result.error||'Vorgang fehlgeschlagen');return result;}
const dateTime=value=>value?new Date(value).toLocaleString('de-DE'):'–';
const money=value=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(value);
function bind(id,fn){$(id).addEventListener('click',async()=>{const button=$(id);button.disabled=true;try{await fn();await refresh();}catch(error){message(error.message,true);}finally{button.disabled=false;}});}
function bankOptions(banks,select=$('bank')){
  const prior=select.value;
  select.replaceChildren(new Option(banks.length?'Bitte Bank auswählen':'Keine Banken verfügbar',''));
  for(const bank of banks)select.add(new Option(bank.name+(bank.beta?' · Beta':''),bank.name));
  select.disabled=!banks.length;
  if(banks.some(bank=>bank.name===prior))select.value=prior;
}
function renderAccounts(s){const signature=JSON.stringify(s.accounts);if(signature===accountsSignature)return;accountsSignature=signature;const box=$('accounts');box.replaceChildren();if(!s.accounts.length){box.textContent='Noch keine freigegebenen Konten.';return;}for(const a of s.accounts){const label=el('label'),input=document.createElement('input');input.type='radio';input.name='account';input.value=a.uid;input.checked=a.selected;input.disabled=a.currency!=='EUR';label.append(input,document.createTextNode((a.iban||'Konto ohne IBAN')+' · '+a.currency));box.append(label);}}
function bookingBox(title,b){const box=el('div');box.append(el('strong',title),el('p',b.date+' · '+money(b.amount)),el('p',b.payee||'Kein Zahlungspartner'),el('p',b.purpose||'Kein Verwendungszweck'));return box;}
function renderReviews(s){const signature=JSON.stringify(s.reviews);$('review-count').textContent=s.reviews.length?'('+s.reviews.length+')':'';if(signature===reviewsSignature)return;reviewsSignature=signature;const box=$('reviews');box.replaceChildren();if(!s.reviews.length){box.textContent='Keine offenen Überschneidungen.';return;}for(const review of s.reviews.slice(0,50)){const card=el('article',undefined,'review'),compare=el('div',undefined,'compare');compare.append(bookingBox('Neu vom Import',review.booking));const prior=el('div');prior.append(el('strong','Bereits vorhandene Buchung(en)'));for(const c of review.candidates)prior.append(bookingBox('',c));compare.append(prior);card.append(compare);if(s.owner){const row=el('div',undefined,'row');for(const [action,label]of[['duplicate','Ist bereits vorhanden'],['add','Als zusätzliche Buchung übernehmen']]){const btn=el('button',label,action==='duplicate'?'secondary':'');btn.addEventListener('click',async()=>{btn.disabled=true;try{await api('review',{id:review.id,action});await refresh();}catch(error){message(error.message,true);btn.disabled=false;}});row.append(btn);}card.append(row);}box.append(card);}if(s.reviews.length>50)box.append(el('p','Es werden zunächst 50 Prüffälle angezeigt. Nach Bearbeitung folgen die weiteren.'));}
let roleSignature='';
$('access-users').onclick=()=>{
  $('user-details').open=true;
  requestAnimationFrame(()=>$('user-access').scrollIntoView());
};
function renderRoles(s){
  const ids=s.allowedUsers||[],managers=s.bankManagers||[];
  const signature=JSON.stringify([ids,managers]);
  if(roleSignature===signature)return;
  roleSignature=signature;
  const list=$('role-list');
  list.replaceChildren();
  if(!ids.length)list.textContent='Noch keine weiteren Benutzer freigegeben.';
  for(const id of ids){
    const row=el('article'),identity=el('div'),suffix=id.slice(-6);
    const ambiguous=ids.some(other=>other!==id&&other.endsWith(suffix));
    identity.append(el('strong','Benutzer •••'+suffix));
    if(ambiguous)identity.append(el('small',id));
    const current=managers.includes(id)?'bankManager':'member';
    const label=el('label','Rolle'),select=el('select');
    select.setAttribute('aria-label','Rolle für Benutzer mit Endung '+suffix);
    select.add(new Option('Mitglied','member'));
    select.add(new Option('Bankverwalter','bankManager'));
    select.value=current;
    label.append(select);
    const save=el('button','Rolle speichern');
    save.disabled=true;
    select.onchange=()=>{save.disabled=select.value===current;$('role-feedback').textContent='';};
    save.onclick=async()=>{
      const role=select.value;
      save.disabled=true;select.disabled=true;
      try{
        const result=await api('role',{id,role});
        $('role-feedback').textContent='Benutzer •••'+suffix+' ist jetzt '+(role==='bankManager'?'Bankverwalter':'Mitglied')+'.'+
          (result.revoked===false?' Bitte eine noch offene Freigabe bei der Bank widerrufen.':'');
        await refresh();
      }catch(error){$('role-feedback').textContent=error.message;}
      finally{select.disabled=false;save.disabled=select.value===current;}
    };
    row.append(identity,label,save);list.append(row);
  }
}
function renderAccess(s){
  const owner=s.owner===true,bank=owner||s.canBank===true;
  for(const n of document.querySelectorAll('.owner-only'))n.hidden=!owner;
  for(const n of document.querySelectorAll('.bank-only'))n.hidden=!bank;
  $('access-role').textContent=owner?'Dashboard-Besitzer':bank?'Bankverwalter':'Freigegebenes Mitglied';
  $('access-info').hidden=bank;
  $('manager-info').hidden=owner||!bank;
  $('access-accounts').hidden=!bank;
  if(owner){
    renderRoles(s);
    if(first&&location.hash==='#user-access')$('access-users').onclick();
  }
  $('access-code').textContent=s.currentUser?.length>6?'•••'+s.currentUser.slice(-6):'–';
  $('access-code').closest('details').hidden=!(s.currentUser?.length>6);
  $('bank-access').hidden=false;
  if(first&&!owner&&(['#quotes','#push','#user-access'].includes(location.hash)||(!bank&&location.hash==='#additional')))
    requestAnimationFrame(()=>$('bank-access').scrollIntoView());
}
async function refresh(){
  const s=await api('status');
  status=s;
  renderAccess(s);
  if(s.owner)renderPush(s.push,first);
  if(s.canBank||s.owner)renderPortfolio(s);
  else{
    $('linked-list').replaceChildren();$('extra-accounts').replaceChildren();
    for(const id of ['extra-link','auth-link']){$(id).hidden=true;$(id).removeAttribute('href');}
    lastPortfolio='';stageId=null;
  }
  $('connection').textContent=s.connected?'Verbunden':s.keyVerified?'Schlüssel geprüft':'Noch nicht verbunden';$('last-sync').textContent=dateTime(s.lastSync);$('valid-until').textContent=dateTime(s.validUntil);$('migration-note').textContent=s.migrationConfirmed?'Datenübernahme bestätigt.':'Bitte den aktuellen Datenstand übernehmen oder den importierten Stand prüfen.';$('migration').disabled=s.migrationConfirmed;$('key-state').textContent=s.keyVerified?'Schlüssel gespeichert und bei Enable Banking geprüft.':'Noch kein geprüfter Schlüssel hinterlegt.';$('bridge').value=s.bridgeSecret||'';$('redirect').textContent=s.redirect||'';$('bridge-state').textContent=s.bridgeConfirmed?'Rückleitungs-Integration verbunden seit '+dateTime(s.bridgeConfirmed):'Rückleitung noch nicht verbunden.';$('user-id').textContent=s.currentUser;$('sync').disabled=s.syncing;$('sync').textContent=s.syncing?'Abruf läuft …':'Alle Konten aktualisieren';if(s.lastResult){const r=s.lastResult;$('sync-result').textContent=`Haushaltskonto · ${r.added} neu · ${r.matched} mit vorhandenen Buchungen abgeglichen · ${r.duplicates} bereits importiert · ${r.review} Überschneidungen zur Prüfung · ${r.foreign} Fremdwährungsumsätze nicht übernommen.`;}if(s.lastError)$('sync-result').textContent='Letzter Abruf fehlgeschlagen: '+s.lastError;renderAccounts(s);renderReviews(s);const balances=$('balances');balances.replaceChildren();for(const a of s.balances){if(a.error){balances.append(el('p',a.error));continue;}for(const b of a.balances){const amount=b.balance_amount;if(amount?.currency==='EUR')balances.append(el('p',`${b.name||b.balance_type}: ${money(Number(amount.amount))}${b.reference_date?' · Stand '+b.reference_date:''}`));}}if(first){$('application-id').value=s.connection.applicationId||'';$('redirect-input').value=s.connection.redirectUrl||'';$('household-iban').value=s.connection.expectedAccount;$('person-first').value=s.people?.first||'Person 1';$('person-second').value=s.people?.second||'Person 2';$('auto-sync').checked=s.settings.autoSync;$('interval').value=s.settings.intervalHours;$('history').value=s.settings.historyDays;$('users').value=(s.allowedUsers||[]).join('\n');first=false;}return s;}
bind('migration',async()=>{await api('migration',{confirmed:true});message('Datenübernahme bestätigt.');});
bind('upload-key',async()=>{const file=$('key').files[0];if(!file)throw Error('Bitte die heruntergeladene PEM-Datei auswählen.');if(file.size>65536)throw Error('Die Schlüsseldatei ist zu groß.');const pem=await file.text();try{await api('key',{pem});message('Schlüssel gespeichert und geprüft.');}finally{$('key').value='';}});
bind('copy-bridge',async()=>{try{await navigator.clipboard.writeText($('bridge').value);message('Verbindungsschlüssel kopiert.');}catch{throw Error('Kopieren nicht verfügbar. Schlüssel anzeigen und manuell kopieren.');}});
$('show-bridge').addEventListener('click',()=>{const show=$('bridge').type==='password';$('bridge').type=show?'text':'password';$('show-bridge').textContent=show?'Verbergen':'Anzeigen';});
bind('load-banks',async()=>{
  const banks=await api('banks');
  bankOptions(banks);bankOptions(banks,$('extra-bank'));
  message(banks.length?'Bankenliste geladen. Wähle im Feld „Bank“ deine Bank aus.':'Keine Banken verfügbar.',!banks.length);
});
bind('authorize',async()=>{if(!$('bank').value)throw Error('Bitte zuerst deine Bank auswählen.');const result=await api('auth',{name:$('bank').value});$('auth-link').href=result.url;$('auth-link').hidden=false;message('Öffne jetzt „Bankfreigabe öffnen“. Danach hier das Konto auswählen.');});
bind('save-account',async()=>{const chosen=document.querySelector('input[name=account]:checked');if(!chosen)throw Error('Bitte das Haushaltskonto auswählen.');await api('accounts',{uids:[chosen.value]});message('Haushaltskonto gespeichert.');});
bind('save-settings',async()=>{await api('settings',{autoSync:$('auto-sync').checked,intervalHours:Number($('interval').value),historyDays:Number($('history').value)});message('Importeinstellungen gespeichert.');});
function syncSummary(r){
  if(r.error)return r.error;
  const balance=r.balanceUpdated?'Saldo aktualisiert':'Kein aktueller gebuchter Saldo';
  return balance+' · '+(r.transactionsUpdated?r.added+' neue Umsätze':'Umsätze nicht aktualisiert');
}
bind('sync',async()=>{
  const results=$('sync-overview');
  results.hidden=true;
  message('Kontostände und Umsätze werden abgerufen …');
  const {results:accounts}=await api('sync',{all:true});
  results.textContent=accounts.map(r=>r.name+' · '+syncSummary(r)).join('\n');
  results.hidden=false;
  const updated=accounts.filter(r=>r.balanceUpdated).length;
  message('Kontostände aktualisiert bei '+updated+' von '+accounts.length+' Konten. Details unter „Konten aktualisieren“.',updated!==accounts.length);
});
bind('save-users',async()=>{
  const ids=$('users').value.toLowerCase().split(/\s+/).filter(Boolean);
  if(status.allowedUsers.some(id=>!ids.includes(id))&&!confirm('Zugriff für die entfernten Benutzer einschließlich ihrer Bankrechte beenden?'))return;
  const result=await api('users',{ids});
  $('role-feedback').textContent='';
  message(result.revoked===false?'Gespeichert. Bitte offene Freigabe bei der Bank widerrufen.':'Benutzerzugriff gespeichert.');
});
bind('disconnect',async()=>{if(!confirm('Zugriff auf das Haushaltskonto beenden? Zusatzkonten bleiben verbunden. Bereits importierte Buchungen bleiben erhalten.'))return;await api('disconnect',{});$('auth-link').hidden=true;message('Bankverbindung beendet.');});
const topicControls=[...document.querySelectorAll('.push-topics input')];
const deviceSelect=$('push-device');
const deviceOption=id=>new Option(id.slice('mobile_app_'.length).replaceAll('_',' '),id);
function renderPush(push,initialize){
  const {settings:s,lastCheck,lastSent,result}=push;
  if(initialize){
    if(s.device){deviceSelect.add(deviceOption(s.device));deviceSelect.value=s.device;}
    $('push-time').value=s.time;
    $('push-level').value=s.level;
    for(const box of topicControls)box.checked=s.topics.includes(box.value);
    if(location.hash==='#push')requestAnimationFrame(()=>$('push').scrollIntoView());
  }
  $('push-state').textContent=s.enabled?'Aktiv · '+s.time+' Uhr':'Aus';
  $('push-state').classList.toggle('active',s.enabled);
  $('push-save').textContent=s.enabled?'Änderungen speichern':'Push aktivieren';
  $('push-off').hidden=!s.enabled;
  const outcomes={checking:'Prüfung läuft …',empty:'Keine passenden Hinweise',unchanged:'Keine neuen Hinweise',sent:'An Home Assistant übergeben',failed:'Prüfung oder Versand fehlgeschlagen. Bitte Gerät und Verbindung prüfen.'};
  const history=$('push-history');
  history.textContent=s.enabled?[lastCheck&&dateTime(lastCheck)+' · '+outcomes[result],lastSent&&lastSent!==lastCheck&&'Zuletzt übergeben am '+dateTime(lastSent)].filter(Boolean).join(' · '):'';
  history.hidden=!history.textContent;
}
function pushAction(id,action){
  $(id).onclick=async()=>{
    const buttons=document.querySelectorAll('#push button');
    for(const button of buttons)button.disabled=true;
    const feedback=$('push-feedback');
    feedback.hidden=false;
    feedback.textContent='Bitte warten …';
    try{feedback.textContent=await action();}
    catch(error){feedback.textContent=error.message;}
    finally{for(const button of buttons)button.disabled=false;}
  };
}
pushAction('push-load',async()=>{
  const {devices}=await api('notifications/devices',{});
  const previous=deviceSelect.value;
  deviceSelect.replaceChildren(new Option('Handy auswählen',''),...devices.map(deviceOption));
  if(devices.includes(previous))deviceSelect.value=previous;
  return devices.length?'Wähle dein Handy aus der Liste aus.':'Kein Gerät gefunden. Öffne die Companion App auf deinem Handy und erlaube Benachrichtigungen.';
});
function selectedDevice(){
  if(!deviceSelect.value)throw Error('Bitte Geräte laden und dein Handy auswählen.');
  return deviceSelect.value;
}
pushAction('push-test',async()=>{
  await api('notifications/test',{device:selectedDevice()});
  return 'Test an Home Assistant übergeben. Prüfe den Empfang auf deinem Handy.';
});
pushAction('push-save',async()=>{
  const saved=await api('notifications',{enabled:true,device:selectedDevice(),time:$('push-time').value,
    level:Number($('push-level').value),topics:topicControls.filter(box=>box.checked).map(box=>box.value)});
  renderPush(saved,false);
  return 'Gespeichert. Die tägliche Prüfung ist aktiv.';
});
pushAction('push-off',async()=>{
  renderPush(await api('notifications',{enabled:false}),false);
  return 'Automatische Push-Hinweise sind aus.';
});

bind('save-connection',async()=>{await api('connection',{applicationId:$('application-id').value,redirectUrl:$('redirect-input').value,expectedAccount:$('household-iban').value});message('Verbindungsdaten gespeichert. Jetzt den PEM-Schlüssel prüfen.');});
bind('save-people',async()=>{await api('people',{first:$('person-first').value,second:$('person-second').value});message('Anzeigenamen gespeichert. Das Dashboard übernimmt sie beim nächsten Laden.');});

let lastPortfolio='',stageId=null;
function action(parent,label,fn){
  const button=el('button',label,'secondary');
  button.onclick=async()=>{
    button.disabled=true;
    try{await fn();await refresh();}
    catch(error){message(error.message,true);}
    finally{button.disabled=false;}
  };
  parent.append(button);
}
async function extraAuth(name,renew){
  if(!name)throw Error('Bitte die Bank des Zusatzkontos wählen.');
  const result=await api('auth',{extra:true,name,renew});
  const link=$('extra-link');
  link.href=result.url;link.hidden=false;link.scrollIntoView({block:'center'});
  message('Öffne die Bankfreigabe. Danach kannst du hier das Zusatzkonto auswählen.');
}
const displayDay=day=>day.split('-').reverse().join('.');
function renderReadStatus(card,a){
  const report=a.report;
  if(a.balance){
    const cash=a.balance.type==='OTHR';
    const label=cash?(a.oldBalance?'Letzter Cash-Stand':'Cash · Verrechnungskonto'):
      a.oldBalance?'Letzter gespeicherter Saldo':'Gebuchter Saldo';
    card.append(el('p',label+' · '+money(a.balance.amount)+' · '+displayDay(a.balance.date)),
      el('small','Saldo abgerufen am '+dateTime(a.balance.fetchedAt)));
    if(cash)card.append(el('small','Sonstiger Saldo (OTHR) · '+(a.included?'Im Vermögen enthalten':'Vom Vermögen ausgeschlossen')));
  }else card.append(el('p','Noch kein gebuchter Saldo'));
  if(a.indications?.length){
    const info=el('div',null,'read-info');
    info.append(el('strong','Weitere Kontostände der Bank'));
    for(const b of a.indications){
      const line=el('p');
      line.append(el('b',b.label+' · '+money(b.amount)),
        el('small',b.type+' · '+(b.inferredDate?'Abgerufen am ':'Stand ')+displayDay(b.date)));
      info.append(line);
    }
    info.append(el('small','Nur zur Information. Diese Beträge fließen nicht ins Vermögen ein.'));
    card.append(info);
  }
  if(a.lastSync)card.append(el('p',a.count===1?'1 gespeicherter Umsatz':a.count+' gespeicherte Umsätze'),
    el('small','Umsätze abgerufen am '+dateTime(a.lastSync)));
  else card.append(el('p','Noch kein erfolgreicher Umsatzabruf'));
  if(a.expired){
    const note=el('div',null,'read-warning');
    note.append(el('strong','Bankfreigabe erneuern'),
      el('p','Die Sitzung ist nicht mehr gültig. Wähle „Erneuern“ und bestätige das bisherige Konto. Gespeicherte Umsätze bleiben erhalten.'));
    const issue=[report?.balance,report?.transactions].find(i=>['EXPIRED_SESSION','CLOSED_SESSION','REVOKED_SESSION','SESSION_DOES_NOT_EXIST'].includes(i?.code));
    if(issue)note.append(el('code',issue.code+(issue.status?' · HTTP '+issue.status:'')));
    card.append(note);
    return;
  }
  card.append(el('small','Freigabe bis '+dateTime(a.validUntil)));
  if(!report){
    if(a.oldBalance||a.failed)card.append(el('p','Der letzte Abruf war unvollständig. Beim nächsten Abruf siehst du hier die Details.','read-warning'));
    return;
  }
  const problem=report.transactions||(report.balance&&!a.indications?.length);
  const box=el(problem?'div':'details',null,problem?'read-warning':'read-info');
  box.append(el(problem?'strong':'summary','Letzter Abruf · '+dateTime(report.at)));
  for(const [label,issue] of [['Saldo',report.balance],['Umsätze',report.transactions]]){
    if(!issue)continue;
    const line=el('p');
    line.append(el('b',label+' · '),issue.reason);
    const code=[issue.code,issue.status&&'HTTP '+issue.status].filter(Boolean).join(' · ');
    if(code)line.append(el('code',code));
    box.append(line);
  }
  if(report.types?.length)box.append(el('code','Nicht auswertbar · '+report.types.join(', ')));
  if(report.consent)box.append(el('p',report.consent));
  box.append(el('small','Umsatzzeitraum '+displayDay(report.from)+' – '+displayDay(report.until)));
  if(report.stats){
    const {added,pending,foreign}=report.stats;
    box.append(el('p',added+' neu gespeichert'+(pending?' · '+pending+' nicht gebucht':'')+(foreign?' · '+foreign+' in Fremdwährung':'')+'.'));
  }
  card.append(box);
}
function renderPortfolio(s){
  if(first&&(location.hash==='#additional'||s.owner&&location.hash==='#quotes'))requestAnimationFrame(()=>$(location.hash.slice(1)).scrollIntoView());
  const stage=s.staged;
  if(!s.pending){$('extra-link').hidden=true;$('auth-link').hidden=true;}
  $('extra-choice').hidden=!stage;$('extra-setup').hidden=!!stage;
  if(stage&&stage.id!==stageId){
    stageId=stage.id;
    $('extra-share').checked=false;
    $('extra-include').checked=true;
    $('extra-include').closest('label').hidden=stage.renew;
    $('extra-heading').textContent=stage.name+(stage.renew?' · Freigabe erneuern':' · Konto auswählen');
    const list=$('extra-accounts');list.replaceChildren();
    for(const a of stage.accounts){
      const label=el('label'),radio=el('input');
      radio.type='radio';radio.name='extra';radio.value=a.uid;
      radio.checked=stage.accounts.length===1;
      label.append(radio,a.name+' · '+a.mask);list.append(label);
    }
    $('extra-save').disabled=!stage.accounts.length;
    if(!stage.accounts.length)list.textContent='Kein passendes EUR-Konto. Bereits verbundene Konten kannst du über „Erneuern“ erneut freigeben.';
  }
  const signature=JSON.stringify([s.portfolio,s.migrationConfirmed]);
  if(!s.portfolio||signature===lastPortfolio)return;
  lastPortfolio=signature;
  const list=$('linked-list');list.replaceChildren();
  $('account-schedule').textContent=!s.migrationConfirmed?'Der Besitzer muss die Datenübernahme in Schritt 1 bestätigen.':
    s.settings.autoSync?'Automatischer Bankabruf alle '+s.settings.intervalHours+' Stunden.':'Automatischer Abruf aus. Du kannst ihn in Schritt 6 aktivieren.';
  $('extra-help').hidden=!!stage;
  for(const a of s.portfolio.accounts){
    const card=el('article'),buttons=el('div',null,'row');
    const update=(action,data={})=>api('additional',{id:a.id,action,...data});
    card.append(el('strong',a.name+' · '+a.mask));
    renderReadStatus(card,a);
    if(!a.expired)action(buttons,'Abrufen',async()=>{
      const r=await update('sync');
      message(syncSummary(r),!r.balanceUpdated||!r.transactionsUpdated);
    });
    if(s.owner)action(buttons,a.included?'Vom Vermögen ausschließen':'Zum Vermögen zählen',()=>update('include',{include:!a.included}));
    action(buttons,'Erneuern',()=>extraAuth(a.name,a.id));
    if(s.owner)action(buttons,'Entfernen',async()=>{
      if(confirm(a.name+' '+a.mask+' trennen und die lokal abgerufenen Umsätze dieses Zusatzkontos löschen? Gesicherte Vermögensstände bleiben erhalten.'))completed(await update('remove'));
    });
    card.append(buttons);list.append(card);
  }
  if(!s.owner)return;
  $('quote-list').replaceChildren();
  for(const q of s.portfolio.quotes){
    const card=el('article'),buttons=el('div',null,'row');
    card.append(el('strong',q.symbol+' · '+q.price.toLocaleString('de-DE',{maximumFractionDigits:6})+' €'),el('p',q.date+(q.failed?' · Letzter Abruf fehlgeschlagen':'')));
    action(buttons,'Aktualisieren',()=>api('quote',{symbol:q.symbol,action:'refresh'}));
    action(buttons,'Deaktivieren',async()=>{
      if(confirm('Kurs für '+q.symbol+' deaktivieren? Für betroffene Positionen gilt wieder der manuelle Wert.'))await api('quote',{symbol:q.symbol,action:'remove'});
    });
    card.append(buttons);$('quote-list').append(card);
  }
}
function completed(result){
  const warning=result.revoked===false;
  message(warning?'Lokal entfernt. Bitte die Freigabe zusätzlich bei der Bank widerrufen.':'Freigabe entfernt.',warning);
}
bind('extra-load',async()=>{
  const banks=await api('banks');
  bankOptions(banks,$('extra-bank'));bankOptions(banks);
  message('Wähle die Bank des Zusatzkontos.');
});
bind('extra-start',()=>extraAuth($('extra-bank').value));
bind('extra-check',async()=>{const s=await refresh();message(s.staged?'Freigabe erhalten. Wähle dein Konto.':'Keine neue Freigabe vorhanden.');});
bind('extra-cancel',async()=>completed(await api('additional',{id:stageId,action:'cancel'})));
bind('extra-save',async()=>{
  const uid=document.querySelector('input[name=extra]:checked')?.value;
  if(!uid||!$('extra-share').checked)throw Error('Bitte Konto auswählen und die gemeinsame Anzeige bestätigen.');
  const result=await api('additional',{id:stageId,action:'select',uid,share:true,include:$('extra-include').checked});
  if(result.revoked===false)return message('Erneuert. Bitte die alte Freigabe zusätzlich bei der Bank widerrufen.',true);
  const r=result.firstRead;
  message('Zusatzkonto verbunden. '+(r?syncSummary(r):'Aktiviere den automatischen Abruf oder wähle „Abrufen“.'),!!r&&(!r.balanceUpdated||!r.transactionsUpdated));
});
bind('quote-add',async()=>{
  const symbol=$('quote-symbol').value.trim().toUpperCase();
  await api('quote',{symbol,action:'refresh'});$('quote-symbol').value='';
  message('Kurs aktiviert. Du kannst ihn jetzt einer Depotposition zuordnen.');
});
refresh().catch(error=>message(error.message,true));
setInterval(()=>refresh().catch(error=>message(error.message,true)),20000);
