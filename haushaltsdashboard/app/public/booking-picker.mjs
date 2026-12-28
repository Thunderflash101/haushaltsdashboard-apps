import {planIcon} from './booking-icons.mjs';

const searchKey=text=>text.trim().toLocaleLowerCase('de').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ß','ss');

export function bookingPicker(){
  const dialog=document.getElementById('booking-picker');
  const title=dialog.querySelector('h2'),search=dialog.querySelector('input');
  const list=dialog.querySelector('.picker-choices');
  const empty=dialog.querySelector('.picker-empty');
  dialog.querySelector('.iconbutton').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    if(dialog.open)return;
    list.replaceChildren();
    search.oninput=null;
  };
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  dialog.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.target===search&&e.key==='Enter'){
      e.preventDefault();
      if(list.childElementCount===1)list.firstElementChild.click();
      return;
    }
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    e.preventDefault();
    const down=e.key==='ArrowDown';
    const next=down?e.target.nextElementSibling:e.target.previousElementSibling;
    if(list.contains(e.target)&&next)next.focus();
    else if(!down&&!search.hidden)search.focus();
    else (down?list.firstElementChild:list.lastElementChild)?.focus();
  };
  return function field({label,booking,value,options,category=false,disabled=false,onChange}){
    const button=document.createElement('button');
    button.type='button';
    button.className='edit-select booking-choice';
    button.disabled=disabled;
    button.textContent=category?value:options.find(([key])=>key===value)?.[1]??value;
    button.setAttribute('aria-label',label+' für Buchung vom '+booking.date+' · '+button.textContent);
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-controls',dialog.id);
    button.onclick=()=>{
      title.textContent=label+' wählen';
      dialog.querySelector('.picker-payee').textContent=booking.payee||booking.date;
      search.hidden=!category;
      search.value='';
      const choices=category?options.map(name=>[name,name]):options;
      function draw(){
        const q=searchKey(search.value);
        list.replaceChildren();
        for(const [key,name] of choices){
          if(!searchKey(name).includes(q))continue;
          const item=document.createElement('button');
          item.type='button';
          item.setAttribute('aria-pressed',String(key===value));
          if(category)item.append(planIcon({category:name}));
          const text=document.createElement('span');
          text.textContent=name;
          item.append(text);
          if(key===value){
            const check=document.createElement('span');
            check.setAttribute('aria-hidden','true');
            check.textContent='✓';
            item.append(check);
          }
          item.onclick=()=>{
            dialog.close();
            if(key!==value&&button.isConnected)onChange(key);
          };
          list.append(item);
        }
        empty.hidden=!!list.childElementCount;
        list.scrollTop=0;
      }
      search.oninput=draw;
      draw();
      dialog.showModal();
      const selected=list.querySelector('[aria-pressed=true]');
      if(category&&matchMedia('(pointer:fine)').matches)search.focus({preventScroll:true});
      else selected?.focus({preventScroll:true});
      // Start at the top if the selected category is already in view.
      if(selected&&selected.getBoundingClientRect().bottom>list.getBoundingClientRect().bottom){
        selected.scrollIntoView({block:'center'});
      }
    };
    return button;
  };
}
