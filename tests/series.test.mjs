import test from 'node:test';
import assert from 'node:assert/strict';
import {groupSeries,inferSeries,purposeChoices,activePlans,duplicatePlans,relatedPlans,applySeries,mergeRules,seriesRule} from '../haushaltsdashboard/app/public/series.mjs';
import {suggestCategory,suggestFixedStatus,matchingRule} from '../haushaltsdashboard/app/lib/categorization.mjs';
import {reconcile} from '../haushaltsdashboard/app/lib/banking.mjs';
import {forecast} from '../haushaltsdashboard/app/public/forecast.mjs';
import {validState} from '../haushaltsdashboard/app/lib/storage.mjs';
const b=(date,more={})=>({payee:'Gemeinde Beispiel',amount:-120.22,date,purpose:'Beitrag',category:'Sonstiges',fixed:'Nein',...more});
const base=()=>({version:1,bookings:['14.11.2025','16.02.2026','15.05.2026'].map(date=>b(date)),rules:[],categories:[],fixed:[]});
const plan={name:'Gemeinde Beispiel · Abgaben',category:'Abgaben',status:'Ja',monthly:120.22/3,matchKeyword:'Gemeinde Beispiel',rhythm:'vierteljährlich',anchorMonth:5,dueDay:15,costOwner:'shared'};

test('exact payee and cents separate different payments, one-offs, refunds and transfers',()=>{
  const state=base();
  const extra=[{amount:120.22},{amount:-120.21},{payee:'Gemeinde Beispiel II'},{currency:'USD'},{contractId:'id'},{splits:[{},{}]},
    {forecastOneOff:true},{flowType:'investment'},{transferPeerId:'id'},{financeId:'refund-target'},{amount:20,refund:{targetId:'refund-target'}}];
  state.bookings.push(...extra.map(x=>b('01.01.2026',x)));
  const groups=groupSeries(state.bookings);
  assert.equal(groups.length,3);
  assert.equal(groups[0].rows.filter(r=>!r.locked).length,3);
  assert.equal(groups[0].suggestion.cycle,3);
});
test('recognizes regular cycles across the year and refuses collisions and irregular spacing',()=>{
  const cycle=(...dates)=>inferSeries(dates.map(date=>({b:b(date)}))).cycle;
  assert.equal(cycle('31.12.2025','31.01.2026','28.02.2026'),1);
  assert.equal(cycle('15.11.2025','15.05.2026'),6);
  assert.equal(cycle('15.11.2025','15.11.2026'),12);
  assert.equal(cycle('15.11.2025','18.11.2025'),0);
  assert.equal(cycle('15.11.2025','15.12.2025','15.03.2026'),0);
  assert.equal(cycle('15.11.2025'),0);
});
test('learns explicit manual labels within each series and does not resolve contradictions silently',()=>{
  const rows=base().bookings.map(b=>({b}));
  Object.assign(rows[0].b,{categoryManual:true,category:'Abgaben',fixedManual:true,fixed:'Nein'});
  assert.equal(inferSeries(rows).category,'Abgaben');
  assert.equal(inferSeries(rows).fixed,'Nein');
  Object.assign(rows[1].b,{categoryManual:true,category:'Kindergarten'});
  assert.ok(inferSeries(rows).mixed);
  assert.equal(inferSeries(rows).category,'');
  rows[1].locked=true;
  assert.equal(inferSeries(rows).category,'Abgaben');
});
test('purpose clues separate recurring charges and avoid assuming a tax solely from its dates',()=>{
  const rows=base().bookings.map(b=>({b}));
  assert.equal(inferSeries(rows).category,'');
  rows[0].b.purpose='Grundsteuer 2025';rows[1].b.purpose='GRUNDSTEUER 2026';rows[2].b.purpose='Kindergarten';
  assert.ok(inferSeries(rows).mixed);
  assert.deepEqual(purposeChoices(rows),[{text:'Grundsteuer',count:2}]);
  assert.equal(inferSeries(rows.slice(0,2)).category,'Grundsteuer');
  assert.equal(inferSeries(rows.slice(2)).category,'Kindergarten');
});
test('matching combines direction, exact payee, amount and optional normalized purpose, including bank imports',()=>{
  const state=base(),[g]=groupSeries(state.bookings);
  const specific=seriesRule(g,'beitrag kind','Kindergarten','Ja');
  const general=seriesRule(g,'','Kommunal','Möglich');
  const payment=b('15.08.2026',{payee:'  gemeinde  BEISPIEL ',purpose:'BEITRAG   Kind A',bankId:'test:one'});
  for(const rules of [[specific,general],[general,specific]]){
    state.rules=rules.reduce(mergeRules,[]);
    assert.equal(matchingRule(payment,state.rules),specific);
    assert.equal(matchingRule(b('04.03.2026'),state.rules),general);
    assert.equal(matchingRule({...payment,amount:120.22},state.rules),null);
    assert.equal(matchingRule({...payment,payee:'Gemeinde Beispiel II'},state.rules),null);
    assert.equal(matchingRule({...payment,amount:-120.23},state.rules),null);
    assert.equal(mergeRules(state.rules,{...specific}).length,2);
  }
  reconcile(state,[payment],'');
  assert.equal(state.bookings.at(-1).category,'Kindergarten');
  assert.equal(state.bookings.at(-1).fixed,'Ja');
});
test('series rules cannot leak via fallback learning to another purpose or amount',()=>{
  const state=base(),[g]=groupSeries(state.bookings);
  const rules=[seriesRule(g,'Kind','Kindergarten','Ja')];
  const known=state.bookings.map(b=>({...b,category:'Kindergarten',fixed:'Ja'}));
  assert.equal(suggestCategory(state.bookings[0],rules,known),null);
  assert.equal(suggestFixedStatus({...known[0],fixed:'Nein'},known,rules),null);
  assert.equal(suggestCategory({...known[0],amount:-100},rules,known),null);
});
test('duplicate plans and contracts account for links, unrelated providers and inactive plans',()=>{
  const state=base(),[g]=groupSeries(state.bookings);
  state.fixed=[plan,{...plan,status:'Nein'},{...plan,name:'Other',matchKeyword:'Other'}];
  state.contracts=[{provider:g.payee,category:plan.category,amount:g.amount,cycleMonths:3,linkedFixedIndex:0,status:'active'}];
  assert.equal(duplicatePlans(activePlans(state)).length,0);
  assert.equal(relatedPlans(activePlans(state),g,plan.category,3).length,1);
  state.fixed.push({...plan});
  assert.equal(duplicatePlans(activePlans(state)).length,1);
  state.contracts[0].status='ended';
  assert.equal(duplicatePlans(activePlans(state)).length,0);
});
test('one undo restores previous fields, matching rules, categories and plans together',()=>{
  const state=base(),prior=structuredClone(state),[g]=groupSeries(state.bookings);
  const rule=seriesRule(g,'','Abgaben','Ja');
  const undo=applySeries(state,{rows:g.rows,category:rule.category,fixed:'Ja',rule,plan,target:'new'});
  assert.equal(validState(state),true);
  const report=forecast({...state,forecast:{horizon:180}},null,{today:'2026-06-01'});
  assert.deepEqual(report.events.filter(e=>e.category==='Abgaben'&&e.status==='planned').map(e=>[e.date,e.amount]),[['2026-08-15',-120.22],['2026-11-15',-120.22]]);
  assert.ok(undo(state.bookings));assert.deepEqual(state,prior);
});
test('updating a fixed plan preserves owner and notes and guards undo against later changes',()=>{
  const state=base();state.fixed=[{...plan,costOwner:'joern',note:'Behalten'}];
  const undo=applySeries(state,{rows:[],category:'Abgaben',fixed:'Ja',target:'0',plan:{dueDay:12}});
  assert.equal(state.fixed[0].costOwner,'joern');assert.equal(state.fixed[0].note,'Behalten');
  state.fixed[0].dueDay=14;
  assert.equal(undo(state.bookings),false);
  assert.equal(state.fixed[0].dueDay,14);
});
