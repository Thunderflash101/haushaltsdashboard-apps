import {brandNames,bookingIcon,merchantKey,payeeKey,isProcessor} from './booking-icons.mjs';

const $=id=>document.getElementById(id);
const collator=new Intl.Collator('de',{sensitivity:'base'});
const choices=Object.entries(brandNames).sort((a,b)=>collator.compare(a[1],b[1]));
const pageSize=20;

// Keep all names in the household. Mixed payment processors are resolved per transaction.
export function groupPayees(bookings){
  const groups=new Map();
  for(const b of bookings){
    const key=payeeKey(b);
    if(!key||isProcessor(b))continue;
    if(!groups.has(key))groups.set(key,{key,name:b.payee.trim(),bookings:[]});
    groups.get(key).bookings.push(b);
  }
  return [...groups.values()].sort((a,b)=>b.bookings.length-a.bookings.length||collator.compare(a.name,b.name));
}

export function setupLogos({getState,commit}){
  const dialog=$('logo-dialog'),search=$('logo-search'),mode=$('logo-filter'),list=$('logo-list');
  let groups=[],settings,page=0;
  // Calculate the automatic matches once per group, not on every search keystroke.
  function inspect(group){
    const keys=new Set();
    group.unknown=null;
    for(const booking of group.bookings){
      const key=merchantKey(booking,settings);
      keys.add(key);
      if(!key)group.unknown=booking;
      if(keys.size>1&&group.unknown)break;
    }
    group.mixed=keys.size>1;
  }
  function show(){
    let missing=0;
    const query=search.value.trim().toLowerCase();
    const results=[];
    for(const group of groups){
      const custom=Object.hasOwn(settings.logoRules,group.key);
      const unknown=group.unknown;
      if(unknown&&!custom)missing++;
      if((mode.value==='missing'&&(!unknown||custom))||(mode.value==='custom'&&!custom))continue;
      if(query&&!group.key.includes(query))continue;
      results.push({group,booking:unknown||group.bookings[0]});
    }
    $('logo-status').textContent=groups.length+' Namen · '+missing+' ohne automatische Zuordnung';
    const pages=Math.max(1,Math.ceil(results.length/pageSize));
    page=Math.min(page,pages-1);
    $('logo-prev').disabled=!page;
    $('logo-next').disabled=page===pages-1;
    $('logo-page').textContent=(page+1)+' / '+pages;
    $('logo-pagination').hidden=pages===1;
    list.replaceChildren();
    for(const {group,booking} of results.slice(page*pageSize,(page+1)*pageSize)){
      const row=document.createElement('div'),label=document.createElement('div');
      row.className='logo-row';
      const name=document.createElement('strong'),meta=document.createElement('small');
      name.textContent=group.name;
      const count=group.bookings.length;
      const select=document.createElement('select');
      select.dataset.picker='logo';
      select.setAttribute('aria-label','Logo für '+group.name);
      select.add(new Option('Automatisch',''));
      select.add(new Option('Kategoriesymbol','category'));
      for(const [id,title] of choices)select.add(new Option(title,id));
      select.value=Object.hasOwn(settings.logoRules,group.key)?settings.logoRules[group.key]:'';
      function update(){
        const icon=bookingIcon(booking,settings);
        meta.textContent=count+(count===1?' Buchung':' Buchungen')+' · '+
          (group.mixed?'Je nach Buchung':icon.title||'Kategoriesymbol');
        row.firstElementChild.replaceWith(icon);
      }
      select.onchange=()=>{
        if(select.value)settings.logoRules[group.key]=select.value;
        else delete settings.logoRules[group.key];
        inspect(group);
        update();
        $('logo-status').textContent='Änderungen werden mit „Speichern“ für den Haushalt übernommen.';
      };
      label.append(name,meta);
      row.append(document.createElement('span'),label,select);
      update();
      list.append(row);
    }
    if(!results.length)list.textContent=mode.value==='missing'&&!query?'Keine offenen Zuordnungen.':'Keine passenden Namen.';
  }
  $('logo-open').onclick=()=>{
    const state=getState();
    settings={logoRules:Object.assign(Object.create(null),state.logoRules),consorsEtfs:!!state.consorsEtfs};
    groups=groupPayees(state.bookings);
    groups.forEach(inspect);
    page=0;
    $('logo-etf').checked=settings.consorsEtfs;
    search.value='';
    mode.value=groups.some(g=>!Object.hasOwn(settings.logoRules,g.key)&&g.unknown)?'missing':'all';
    show();
    dialog.showModal();
  };
  search.oninput=mode.onchange=()=>{page=0;show();};
  $('logo-etf').onchange=e=>{settings.consorsEtfs=e.target.checked;groups.forEach(inspect);page=0;show();};
  $('logo-prev').onclick=()=>{page--;show();list.scrollIntoView({block:'start'});};
  $('logo-next').onclick=()=>{page++;show();list.scrollIntoView({block:'start'});};
  $('logo-close').onclick=()=>dialog.close();
  $('logo-save').onclick=()=>{dialog.close();commit(settings);};
  dialog.addEventListener('close',()=>{list.replaceChildren();groups=[];settings=null;});
}
