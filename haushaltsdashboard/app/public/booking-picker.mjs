const searchKey=text=>text.trim().toLocaleLowerCase('de').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ß','ss');

function fieldName(select){
  const label=select.labels?.[0];
  return select.getAttribute('aria-label')||label?.querySelector('span')?.textContent||
    label?.textContent.trim()||'Auswahl';
}

function createDialog(){
  const dialog=document.createElement('dialog');
  dialog.id='booking-picker';
  dialog.className='modal';
  dialog.setAttribute('aria-labelledby','picker-title');
  dialog.innerHTML=`
    <div class="modal-head">
      <div><h2 id="picker-title"></h2><div class="picker-payee"></div></div>
      <button class="iconbutton" type="button" aria-label="Schließen" autofocus>×</button>
    </div>
    <input type="search" autocomplete="off" enterkeyhint="search">
    <div class="picker-choices"></div>
    <p class="picker-empty" role="status" hidden></p>`;
  document.body.append(dialog);
  const title=dialog.querySelector('h2'),search=dialog.querySelector('input');
  const list=dialog.querySelector('.picker-choices'),empty=dialog.querySelector('.picker-empty');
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
      const available=list.querySelectorAll('button:enabled');
      if(available.length===1)available[0].click();
      return;
    }
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    e.preventDefault();
    const available=[...list.querySelectorAll('button:enabled')];
    const index=available.indexOf(e.target),down=e.key==='ArrowDown';
    if(index<=0&&!down&&!search.hidden)search.focus();
    else if(index<0)(down?available[0]:available.at(-1))?.focus();
    else available[(index+(down?1:-1)+available.length)%available.length]?.focus();
  };
  return function open({trigger,label,subtitle='',items,placeholder,initial='',icon,choose}){
    if(dialog.open)return;
    title.textContent=label;
    dialog.querySelector('.picker-payee').textContent=subtitle;
    search.hidden=!placeholder&&!initial&&items.length<8;
    search.placeholder=placeholder||'Liste durchsuchen';
    search.setAttribute('aria-label',search.placeholder);
    search.value=initial;
    function draw(){
      const q=searchKey(search.value);
      list.replaceChildren();
      for(const entry of items){
        if(q&&!searchKey(entry.name).includes(q))continue;
        const item=document.createElement('button');
        item.type='button';
        item.disabled=!!entry.disabled;
        item.setAttribute('aria-pressed',String(entry.selected));
        const image=icon?.(entry);
        if(image){
          image.setAttribute('aria-hidden','true');
          item.append(image);
        }
        const text=document.createElement('span');
        text.textContent=entry.name;
        item.append(text);
        if(entry.selected){
          const check=document.createElement('span');
          check.setAttribute('aria-hidden','true');
          check.textContent='✓';
          item.append(check);
        }
        item.onclick=()=>{
          dialog.close();
          if(!entry.selected&&trigger.isConnected)choose(entry);
        };
        list.append(item);
      }
      empty.textContent=q?'Keine passenden Einträge gefunden.':'Keine Einträge verfügbar.';
      empty.hidden=!!list.childElementCount;
      list.scrollTop=0;
    }
    search.oninput=draw;
    draw();
    trigger.focus({preventScroll:true});
    dialog.showModal();
    const selected=list.querySelector('[aria-pressed=true]');
    if(initial||(!search.hidden&&matchMedia('(pointer:fine)').matches)){
      search.focus({preventScroll:true});
      search.setSelectionRange(initial.length,initial.length);
    }else (selected&&!selected.disabled?selected:list.querySelector('button:enabled'))?.focus({preventScroll:true});
    if(selected&&selected.getBoundingClientRect().bottom>list.getBoundingClientRect().bottom){
      selected.scrollIntoView({block:'center'});
    }
  };
}

// Read the live options on every opening. Forms, validation, dynamic lists and
// existing change handlers all keep using the original select as their source.
export function setupPickers({categoryIcon,logoIcon}={}){
  const open=createDialog();
  const isSelect=target=>target instanceof HTMLSelectElement&&!target.multiple&&target.size<=1&&!target.matches(':disabled');
  function openSelect(select,initial=''){
    const category=select.dataset.picker==='category',logo=select.dataset.picker==='logo';
    let placeholder='';
    if(category)placeholder='Kategorie suchen';
    else if(logo)placeholder='Logo suchen';
    else if(select.id==='bank'||select.id==='extra-bank')placeholder='Bank suchen';
    else if(select.id.endsWith('-month')&&select.options.length>=8)placeholder='Monat suchen';
    const items=[...select.options].filter(o=>!o.hidden).map(option=>({
      name:option.label,selected:option.selected,disabled:option.matches(':disabled'),option
    }));
    open({trigger:select,label:fieldName(select),items,initial,placeholder,
      icon:category?entry=>entry.option.value&&entry.option.value!=='all'&&categoryIcon(entry.name):
        logo?entry=>logoIcon(entry.option.value):null,
      choose:({option})=>{
        if(!isSelect(select)||select.options[option.index]!==option||option.matches(':disabled')||option.selected)return;
        select.selectedIndex=option.index;
        select.dispatchEvent(new Event('input',{bubbles:true}));
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }});
  }
  // Suppress the native popup before it appears. Open on click so a swipe to
  // scroll across a field never selects an item or opens the sheet.
  for(const event of ['pointerdown','mousedown']){
    document.addEventListener(event,e=>{
      if(e.button===0&&isSelect(e.target))e.preventDefault();
    },true);
  }
  document.addEventListener('click',e=>{
    if(!isSelect(e.target)||e.defaultPrevented)return;
    e.preventDefault();
    openSelect(e.target);
  });
  document.addEventListener('keydown',e=>{
    if(!isSelect(e.target)||e.isComposing||e.defaultPrevented||e.metaKey||e.ctrlKey)return;
    const activate=['Enter',' ','ArrowDown','ArrowUp','F4'].includes(e.key);
    if(!activate&&(e.key.length!==1||e.altKey))return;
    e.preventDefault();
    openSelect(e.target,activate?'':e.key);
  });
  document.documentElement.classList.add('has-pickers');

  function chooseCategory(trigger,names,value,onChange,subtitle=''){
    open({trigger,label:'Kategorie wählen',subtitle,placeholder:'Kategorie suchen',
      items:names.map(name=>({name,selected:name===value})),icon:entry=>categoryIcon(entry.name),
      choose:entry=>onChange(entry.name)});
  }
  function choice({label,booking,value,options,category=false,disabled=false,onChange}){
    const button=document.createElement('button');
    button.type='button';
    button.className='edit-select booking-choice';
    button.disabled=disabled;
    button.textContent=category?value:options.find(([key])=>key===value)?.[1]??value;
    button.setAttribute('aria-label',label+' für Buchung vom '+booking.date+' · '+button.textContent);
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-controls','booking-picker');
    button.onclick=()=>{
      const subtitle=booking.payee||booking.date;
      if(category)return chooseCategory(button,options,value,onChange,subtitle);
      open({trigger:button,label:label+' wählen',subtitle,
        items:options.map(([key,name])=>({key,name,selected:key===value})),choose:entry=>onChange(entry.key)});
    };
    return button;
  }
  return {choice,chooseCategory};
}
