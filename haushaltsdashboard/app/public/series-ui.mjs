import {bookingIcon} from './booking-icons.mjs';
import {matchingRule} from './categorization.mjs';
import {norm,cycles,groupSeries,purposeChoices,inferSeries,activePlans,duplicatePlans,relatedPlans,seriesRule,mergeRules,applySeries} from './series.mjs';

const $=id=>document.getElementById(id);
function el(tag,text,cls){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function field(name,input){
  const label=el('label',undefined,'series-field');label.append(el('span',name),input);return label;
}
function input(id,type='text',value=''){
  const node=el('input');node.id=id;node.type=type;node.value=value;return node;
}
function select(id,options){
  const node=el('select');node.id=id;
  for(const [key,label] of options)node.add(new Option(label,key));
  return node;
}
function check(id,label,checked){
  const box=input(id,'checkbox');box.checked=checked;
  const wrap=el('label',undefined,'series-check');wrap.append(box,el('span',label));return wrap;
}
const note=text=>el('p',text,'series-note');
const warning=text=>el('div',text,'series-warn');
const status=f=>f==='Ja'?'Sicher':f==='Nein'?'Variabel':'Möglich';
const monthNames=Array.from({length:12},(_,i)=>[i+1,new Date(2026,i,1).toLocaleString('de',{month:'long'})]);

export function setupSeries({getState,commit,eur,chooseCategory}){
  const dialog=$('series-dialog'),body=$('series-body'),next=$('series-next'),back=$('series-back');
  let state,groups,plans,query,page;
  const close=()=>dialog.close();
  $('series-close').onclick=close;
  function screen(title,previous,action,run){
    $('series-title').textContent=title;
    body.replaceChildren();body.scrollTop=0;
    back.textContent=previous?'Zurück':'Schließen';back.onclick=previous||close;
    next.hidden=!run;next.textContent=action||'';next.onclick=run||null;next.disabled=false;
  }
  function heading(g){
    const hero=el('div',undefined,'series-hero');
    hero.append(bookingIcon(g.rows[0].b,state),el('strong',g.payee),el('b',eur(g.amount)));
    return hero;
  }
  function list(){
    screen('Serien prüfen');
    const duplicates=duplicatePlans(plans);
    if(duplicates.length){
      const details=el('details',undefined,'series-warn');
      details.append(el('summary',duplicates.length+' mögliche Doppelungen im Fixkostenplan'));
      for(const rows of duplicates)details.append(el('p',rows.map(f=>f.name+' ('+f.category+')').join(' · ')+' — '+eur(rows[0].monthly*rows[0].cycle)+' '+cycles[rows[0].cycle]));
      details.append(note('Gleiche Namen oder Suchtexte, Beträge und Rhythmen. Prüfe die Posten unter Fixkosten und Verträge. Es wird nichts gelöscht.'));
      body.append(details);
    }
    const search=input('series-search','search',query),results=el('div'),more=el('button','Mehr anzeigen','btn small');
    search.placeholder='Name, Betrag oder Zweck';
    body.append(note('Wähle eine Abbuchungsserie. Die Erkennung vergleicht alle Monate. Gutschriften und geschützte Einzelbuchungen bleiben außen vor.'),field('Suchen',search),results,more);
    function show(){
      const q=norm(query),matches=groups.filter(g=>!q||norm(g.payee).includes(q)||norm(eur(g.amount)).includes(q)||String(g.amount).includes(q)||g.rows.some(r=>norm(r.b.purpose).includes(q)));
      results.replaceChildren();
      if(!matches.length)results.append(note('Keine passenden Abbuchungen gefunden.'));
      for(const g of matches.slice(0,page*20)){
        const button=el('button',undefined,'series-item'),s=g.suggestion;
        const text=el('span');text.append(el('strong',g.payee),el('small',[g.rows.length+' ×',cycles[s.cycle]||'Rhythmus offen',s.mixed?'Unterschiedliche Zuordnungen':s.category,s.learned?'Manuell bearbeitet':''].filter(Boolean).join(' · ')));
        button.append(bookingIcon(g.rows[0].b,state),text,el('b',eur(g.amount)),el('span','›'));
        button.onclick=()=>editor(g);results.append(button);
      }
      more.hidden=matches.length<=page*20;
    }
    search.oninput=()=>{query=search.value;page=1;show()};
    more.onclick=()=>{page++;show()};show();search.focus();
  }
  function editor(g){
    screen('Serie zuordnen',list,'Vorschau',preview);
    const purpose=input('series-purpose');purpose.maxLength=120;purpose.placeholder='Optionales Stichwort';
    const category=input('series-category');category.maxLength=100;category.placeholder='Wählen oder neu eingeben';
    const categoryField=el('div',undefined,'series-field'),label=el('label','Kategorie');
    label.htmlFor=category.id;
    const entry=el('div',undefined,'series-category-entry');
    const pick=el('button',undefined,'btn');
    pick.type='button';
    pick.setAttribute('aria-label','Kategorie auswählen');
    pick.setAttribute('aria-haspopup','dialog');
    pick.onclick=()=>chooseCategory(pick,state.categories,category.value,name=>{
      category.value=name;
      refreshPlans();
    });
    entry.append(category,pick);
    categoryField.append(label,entry);
    const fixed=select('series-fixed',[['Ja','Sicher'],['Möglich','Möglich'],['Nein','Variabel']]);
    const grid=el('div',undefined,'series-grid'),info=el('div'),rowsBox=el('div',undefined,'series-rows');
    grid.append(categoryField,field('Fixkosten',fixed));
    const future=check('series-future','Regel für künftige Bank- und CSV-Importe speichern',true);
    const cycle=select('series-cycle',[['0','Offen'],...Object.entries(cycles)]),target=select('series-target',[]);
    const day=input('series-day','number');day.min=1;day.max=31;
    const anchor=select('series-anchor',monthNames);
    const controls=el('div',undefined,'series-grid'),schedule=el('div',undefined,'series-grid'),planInfo=el('div'),error=el('div');
    controls.append(field('Rhythmus',cycle),field('Fixkostenplan',target));
    schedule.append(field('Fälligkeitstag',day),field('Bezugsmonat',anchor));
    const choices=el('div',undefined,'series-choices');
    for(const {text,count} of purposeChoices(g.rows)){
      const button=el('button',text+' · '+count,'btn small');
      button.dataset.word=text;
      button.onclick=()=>{purpose.value=purpose.value===text?'':text;refresh()};
      choices.append(button);
    }
    body.append(heading(g),field('Verwendungszweck enthält',purpose),choices,info,grid,future,controls,schedule,planInfo,
      el('h3','Bisherige Abbuchungen'),note('Manuelle Entscheidungen sind zunächst abgewählt. Verknüpfte, einmalige und aufgeteilte Buchungen bleiben geschützt.'),rowsBox,error);
    let matched,selected,suggestion;
    const chosen=()=>matched.filter(r=>selected.has(r.index)&&!r.locked);
    function summary(){
      info.replaceChildren(note(matched.length+' Treffer · '+chosen().length+' ausgewählt · '+(cycles[suggestion.cycle]||'kein eindeutiger Rhythmus')+
        (suggestion.learned?' · Vorschlag aus deinen Änderungen':'')));
      if(suggestion.mixed)info.append(warning('Abweichende Zuordnungen. Grenze die Serie über den Verwendungszweck ein oder prüfe die Auswahl einzeln.'));
      if(g.processor&&future.firstChild.checked&&!norm(purpose.value))info.append(warning('Bei Zahlungsdiensten benötigt eine neue Regel ein Stichwort zum tatsächlichen Anbieter.'));
    }
    function refresh(){
      for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.word===purpose.value));
      matched=g.rows.filter(r=>norm(r.b.purpose).includes(norm(purpose.value)));
      selected=new Set(matched.filter(r=>!r.locked&&!r.manual).map(r=>r.index));
      suggestion=inferSeries(matched);
      category.value=suggestion.category||'';fixed.value=suggestion.fixed||'Möglich';
      cycle.value=String(suggestion.cycle||0);day.value=suggestion.day||'';anchor.value=String(suggestion.anchor||1);
      rowsBox.replaceChildren();
      for(const r of matched){
        const b=r.b,label=check('series-row-'+r.index,'',selected.has(r.index)),box=label.firstChild;
        box.disabled=r.locked;
        label.lastChild.append(el('strong',b.date+' · '+(b.category||'Sonstiges')+' · '+status(b.fixed||'Nein')+
          (r.locked?' · Geschützt':r.manual?' · Manuell':'')),el('small',b.purpose||'Ohne Verwendungszweck'));
        box.onchange=()=>{if(box.checked)selected.add(r.index);else selected.delete(r.index);summary();validate()};
        rowsBox.append(label);
      }
      summary();refreshPlans();
    }
    function refreshPlans(){
      const active=fixed.value==='Ja',n=Number(cycle.value);
      controls.hidden=!active;
      const similar=relatedPlans(plans,g,category.value,n);
      target.replaceChildren(new Option('Unverändert',''));
      planInfo.replaceChildren();
      if(active&&similar.length){
        planInfo.append(warning('Mögliche Doppelung mit '+similar.map(f=>f.name+' ('+eur(f.monthly)+'/Monat)').join(', ')+'. Ein zusätzlicher Posten ist gesperrt. Verträge bearbeitest du unter „Verträge“.'));
        for(const f of similar)if(f.index!==null)target.add(new Option('Anpassen · '+f.name,String(f.index)));
      }else if(active)target.add(new Option('Neuer Posten','new'));
      target.disabled=!active||!n||target.options.length===1;
      if(active&&n)planInfo.append(note(eur(g.amount)+' '+cycles[n]+' · '+eur(g.amount/n)+' pro Monat im Budget. Der Rhythmus wird mit dem Planposten gespeichert.'));
      validate();
    }
    function validate(){
      const cat=norm(category.value),planned=!!target.value;
      schedule.hidden=!planned;anchor.parentNode.hidden=cycle.value==='1';
      let reason='';
      if(!matched.some(r=>!r.locked))reason='Keine bearbeitbare Buchung gefunden.';
      else if(!cat)reason='Bitte eine Kategorie angeben.';
      else if(category.value.length>100)reason='Der Kategoriename darf höchstens 100 Zeichen haben.';
      else if(!selected.size&&!future.firstChild.checked&&!planned)reason='Wähle eine Buchung, eine Regel oder einen Planposten.';
      else if(g.processor&&future.firstChild.checked&&!norm(purpose.value))reason='Bitte ein Stichwort ergänzen oder die Regel abwählen.';
      else if(planned&&(!day.value||!day.validity.valid))reason='Bitte einen Fälligkeitstag von 1 bis 31 eintragen.';
      error.textContent=reason;error.className=reason?'series-warn':'';
      next.disabled=!!reason;
    }
    function preview(){
      const categoryName=state.categories.find(c=>norm(c)===norm(category.value))||category.value.trim();
      const rule=future.firstChild.checked?seriesRule(g,purpose.value,categoryName,fixed.value):null;
      const rows=chosen(),n=Number(cycle.value),index=target.value;
      const plan=index?{category:categoryName,monthly:g.amount/n,rhythm:cycles[n],status:'Ja',dueDay:Number(day.value),
        anchorMonth:Number(anchor.value),matchKeyword:g.payee,...(index==='new'?{name:g.payee+' · '+categoryName,costOwner:'shared',note:''}:{})}:null;
      const batch={rows,rule,category:categoryName,fixed:fixed.value,plan,target:index};
      const restore=[...body.childNodes];
      screen('Änderungen prüfen',()=>{
        screen('Serie zuordnen',list,'Vorschau',preview);body.append(...restore);validate();
      },'Übernehmen',()=>{
        if(!commit(state,()=>applySeries(state,batch),rows.length+' Buchungen · Serie gespeichert')){
          next.disabled=true;body.append(warning('Der Datenstand hat sich geändert. Bitte neu laden.'));return;
        }
        close();
      });
      body.append(heading(g),el('h3',categoryName+' · '+status(fixed.value)),note(rows.length+' von '+g.rows.length+' bisherigen Buchungen werden als Ausgaben zugeordnet. '+(g.rows.length-rows.length)+' bleiben unverändert.'));
      if(rule){
        const merged=mergeRules(state.rules,rule);
        body.append(el('h3','Künftige Abbuchungen'),note('Genau „'+g.payee+'“ · '+eur(g.amount)+(rule.purposeContains?' · Zweck enthält „'+rule.purposeContains+'“':' · jeder Verwendungszweck')));
        if(merged.length<=state.rules.length)body.append(warning('Eine Regel mit denselben Kriterien wird ersetzt.'));
        if(matched.some(r=>matchingRule(r.b,merged)!==rule))body.append(warning('Für einzelne Treffer haben genauere Zweckregeln weiterhin Vorrang.'));
        if(!rule.purposeContains&&rows.length<matched.length)body.append(warning('Die Regel gilt künftig auch für gleich hohe Abbuchungen, die du hier ausgelassen hast.'));
      }else body.append(note('Keine Änderung der Importregeln.'));
      if(plan){
        const old=state.fixed[index];
        body.append(el('h3',old?'Plan anpassen · '+old.name:'Neuer gemeinsamer Planposten'),
          note((old?'Bisher '+old.category+' · '+eur(old.monthly)+'/Monat · '+old.rhythm+' → ':'')+eur(g.amount)+' '+cycles[n]+' am '+plan.dueDay+'.'+(n>1?' · Bezugsmonat '+monthNames[plan.anchorMonth-1][1]:'')+' · '+eur(plan.monthly)+'/Monat'));
      }else body.append(note('Der Fixkostenplan bleibt unverändert.'));
      if(rows.length){
        const details=el('details');details.append(el('summary','Betroffene Buchungen ('+rows.length+')'));
        for(const {b} of rows)details.append(note(b.date+' · '+b.category+' · '+status(b.fixed)+' → '+categoryName+' · '+status(fixed.value)+' · '+b.purpose));
        body.append(details);
      }
      body.append(note('Du kannst diesen Schritt bis zur nächsten Änderung oder zum Neuladen rückgängig machen.'));
    }
    purpose.oninput=refresh;category.oninput=refreshPlans;cycle.onchange=refreshPlans;fixed.onchange=refreshPlans;
    target.onchange=validate;day.oninput=validate;future.firstChild.onchange=()=>{summary();validate()};refresh();
  }
  $('series-open').onclick=()=>{
    state=getState();groups=groupSeries(state.bookings);plans=activePlans(state);
    query=$('booking-search').value;page=1;
    list();dialog.showModal();
  };
  dialog.addEventListener('close',()=>{body.replaceChildren();next.onclick=null;back.onclick=null;state=groups=plans=null});
}
