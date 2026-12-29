function asciiDateDigits(text){
  return text.replace(/[０-９]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xfee0));
}
function formatCalendarDateInput(el,value,start,end,trailing){
  const normalized=asciiDateDigits(value).replace(/[／-]/g,'/');
  const digits=normalized.replace(/\D/g,'');
  const year=digits.slice(0,4);
  const separated=normalized.match(/^\d{4}\/(\d{1,2})\//);
  const shortMonth=/^[2-9]$/.test(digits[4]||'');
  const monthLength=separated?separated[1].length:shortMonth?1:2;
  const rawMonth=digits.slice(4,4+monthLength);
  const monthComplete=rawMonth.length===2||(rawMonth.length===1&&(shortMonth||separated));
  const month=!monthComplete?rawMonth:rawMonth==='13'?'01':rawMonth.padStart(2,'0');
  const day=digits.slice(4+monthLength,6+monthLength);
  const yearSlash=year.length===4&&(month||trailing)?'/':'';
  const monthSlash=monthComplete&&(day||trailing)?'/':'';
  const result=year+yearSlash+month+monthSlash+day;
  const map=pos=>{
    const count=asciiDateDigits(value.slice(0,pos)).replace(/\D/g,'').length;
    if(count<4)return count;
    const afterYear=year.length+yearSlash.length;
    if(count===4)return afterYear;
    if(count<4+monthLength)return afterYear+Math.min(count-4,month.length);
    return Math.min(result.length,afterYear+month.length+monthSlash.length+count-4-monthLength);
  };
  el.value=result;
  try{el.setSelectionRange(map(start),map(end));}catch{}
}
function bindTaskDateInput(input) {
  bindAutoDateTimeInput(input,'date',null,(type)=>{
    if(type.startsWith('delete'))return;
    const {value,selectionStart,selectionEnd}=input;
    formatCalendarDateInput(input,value,selectionStart??value.length,selectionEnd??value.length,type!=='blur');
  });
  input.inputMode='numeric';
  const hint=document.createElement('small');
  hint.className='calendar-date-input-hint';
  hint.id=input.id+'MonthHint';
  hint.textContent='如要輸入1月，請輸入13';
  input.after(hint);
  const existing=input.getAttribute('aria-describedby');
  input.setAttribute('aria-describedby',[existing,hint.id].filter(Boolean).join(' '));
  const updateHint=()=>{hint.hidden=document.activeElement!==input||!/^\d{4}\/?1$/.test(asciiDateDigits(input.value));};
  for(const event of ['input','focus','blur','compositionend'])input.addEventListener(event,updateHint);
  updateHint();
}

function taskPageRelease(offset,width,velocity) {
  const distance=Math.abs(offset);
  const sameDirection=Math.sign(velocity)===Math.sign(offset);
  const projected=distance+(sameDirection?Math.min(Math.abs(velocity),1.5)*120:0);
  return distance>=width*.20||distance>=12&&sameDirection&&projected>=width*.24 ? -Math.sign(offset) : 0;
}
function bindHorizontalPageDrag(viewport,track,{prepare,commit,canDrag,movingClass,allowDirection=()=>true}) {
  let gesture=null,settle=null,suppressClick=false;
  const transform=offset=>`translate3d(${offset}px,0,0)`;
  function stopSettle() {
    if(!settle)return 0;
    const active=settle;
    const visual=window.getComputedStyle(track).transform;
    const values=visual.match(/^matrix(?:3d)?\((.+)\)$/)?.[1].split(',').map(Number);
    const offset=values ? values[values.length===16?12:4]||0 : 0;
    settle=null;
    track.style.transform=transform(offset);
    active.cancel();
    return offset;
  }
  function begin(id,x,y,time) {
    if(!canDrag()||gesture)return;
    const resuming=Boolean(settle);
    const origin=stopSettle();
    suppressClick=resuming;
    gesture={id,x,y,width:viewport.clientWidth||1,origin,offset:origin,time,sampleX:x,velocity:0,locked:resuming};
  }
  function move(id,x,y,time,preventScroll,capturePointer) {
    if(!gesture||gesture.id!==id)return;
    const dx=x-gesture.x,dy=y-gesture.y;
    if(!gesture.locked){
      if(Math.max(Math.abs(dx),Math.abs(dy))<4)return;
      if(Math.abs(dy)>Math.abs(dx)){gesture=null;return;}
      gesture.locked=true;
      if(capturePointer)viewport.setPointerCapture(id);
      viewport.classList.add(movingClass);
    }
    preventScroll();
    const elapsed=time-gesture.time;
    if(elapsed>0&&x!==gesture.sampleX){
      const measured=(x-gesture.sampleX)/elapsed;
      gesture.velocity=elapsed>60?measured:gesture.velocity*.35+measured*.65;
      gesture.sampleX=x;
      gesture.time=time;
    }
    let offset=Math.max(-gesture.width,Math.min(gesture.width,gesture.origin+dx));
    const direction=-Math.sign(offset);
    if(direction&&allowDirection(direction))prepare?.(direction);
    else offset*=.22;
    gesture.offset=offset;
    track.style.transform=transform(offset);
  }
  function finish(id,time,cancelled) {
    if(!gesture||gesture.id!==id)return;
    const {offset,width,locked,velocity,time:sampleTime}=gesture;
    gesture=null;
    if(!locked)return;
    suppressClick=true;
    const direction=cancelled?0:taskPageRelease(offset,width,time-sampleTime<85?velocity:0);
    const delta=direction&&allowDirection(direction)?direction:0;
    const target=-delta*width;
    if(delta)prepare?.(delta);
    const complete=()=>{
      if(delta&&viewport.isConnected&&canDrag())commit(delta);
      viewport.classList.remove(movingClass);
      track.style.transform='';
    };
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduced||Math.abs(target-offset)<1||typeof track.animate!=='function'){
      complete();
      return;
    }
    const timing={duration:Math.max(110,Math.min(240,Math.abs(target-offset)*.58)),
      easing:'cubic-bezier(.22,.75,.24,1)',fill:'forwards'};
    const animation=track.animate([{transform:transform(offset)},{transform:transform(target)}],timing);
    settle=animation;
    animation.finished.then(()=>{
      if(settle!==animation)return;
      settle=null;
      complete();
      animation.cancel();
    },()=>{
      if(settle!==animation)return;
      settle=null;
      complete();
    });
  }
  // Let vertical touch scrolling continue until a horizontal drag is detected.
  viewport.addEventListener('touchstart',event=>{
    if(event.touches.length!==1){
      if(gesture)finish(gesture.id,event.timeStamp,true);
      return;
    }
    const touch=event.touches[0];
    begin('touch:'+touch.identifier,touch.clientX,touch.clientY,event.timeStamp);
  },{passive:true});
  viewport.addEventListener('touchmove',event=>{
    if(event.touches.length!==1)return;
    const touch=event.touches[0];
    move('touch:'+touch.identifier,touch.clientX,touch.clientY,event.timeStamp,()=>{
      if(event.cancelable)event.preventDefault();
    },false);
  },{passive:false});
  viewport.addEventListener('touchend',event=>{
    for(const touch of event.changedTouches) {
      const id='touch:'+touch.identifier;
      if(gesture?.id!==id)continue;
      finish(id,event.timeStamp,false);
    }
  },{passive:true});
  viewport.addEventListener('touchcancel',event=>{
    if(gesture&&typeof gesture.id==='string')finish(gesture.id,event.timeStamp,true);
  },{passive:true});
  viewport.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch'||event.button!==0||event.isPrimary===false)return;
    begin(event.pointerId,event.clientX,event.clientY,event.timeStamp);
    if(gesture?.id===event.pointerId&&gesture.locked)viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    move(event.pointerId,event.clientX,event.clientY,event.timeStamp,()=>{},true);
  });
  viewport.addEventListener('pointerup',event=>finish(event.pointerId,event.timeStamp,false));
  viewport.addEventListener('pointercancel',event=>finish(event.pointerId,event.timeStamp,true));
  viewport.addEventListener('lostpointercapture',event=>{
    if(event.target===viewport)finish(event.pointerId,event.timeStamp,true);
  });
  viewport.addEventListener('pointerleave',event=>{
    if(gesture?.id===event.pointerId&&!gesture.locked)gesture=null;
  });
  viewport.addEventListener('click',event=>{
    if(!suppressClick&&!settle)return;
    suppressClick=false;
    event.preventDefault();event.stopImmediatePropagation();
  },true);
}

function safeCategoryColor(value){
  return /^#[a-f\d]{3}(?:[a-f\d]{3})?$/i.test(value||'')?value:'#64748b';
}
function readTaskEditValues(text,rawDate,time,category){
  text=text.trim();rawDate=rawDate.trim();time=time.trim();
  if(!text)throw new Error('請輸入任務名稱');
  if(!rawDate){
    if(time)throw new Error('設定截止時間前請先輸入日期');
    return {text,dueAt:null,dueHasTime:false,category};
  }
  const m=rawDate.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if(!m)throw new Error('截止日期格式請使用 YYYY/MM/DD');
  const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]),check=new Date(y,mo-1,d);
  if(check.getFullYear()!==y||check.getMonth()!==mo-1||check.getDate()!==d)throw new Error('請輸入有效的截止日期');
  if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('截止時間格式請使用 HH:MM（24小時制）');
  const due=new Date(y,mo-1,d,...(time?time.split(':').map(Number):[23,59]),0,0);
  return {text,dueAt:due.toISOString(),dueHasTime:!!time,category};
}
const defaultTaskFilters={category:'',order:'asc',start:'',end:''};
const taskSortKey='calendar.taskDeadlineOrder';
let taskFilters={...defaultTaskFilters},taskListDeadlineTimer;
try{if(localStorage.getItem(taskSortKey)==='desc')taskFilters.order='desc';}catch{}
const taskGroupStates=new Map();
let selectedDesktopTask='';
const taskDesktopMedia=()=>window.matchMedia('(min-width: 1024px)');

function selectTaskTab(mode){
  if((state.taskViewMode==='past'?'past':'active')===mode)return;
  selectedDesktopTask='';
  state.taskViewMode=mode;
  renderTasksView();
}
function taskDeadlineGroups(tasks,mode,filters,now=new Date()){
  const today=dateKey(now), weekdays=['日','一','二','三','四','五','六'];
  const {category,order,start,end}=filters;
  const dates=tasks.filter(task=>(mode==='past'?task.completed:!task.completed)&&(!category||task.category===category)).map(task=>{
    const due=getTaskCounterDate(task);
    const key=due?dateKey(due):'';
    const deadline=!due?null:task.dueHasTime?+due:
      +new Date(due.getFullYear(),due.getMonth(),due.getDate()+1);
    return {task,due,key,deadline};
  }).filter(({key})=>(!start||key>=start)&&(!end||Boolean(key)&&key<=end));
  let nextChange=Infinity;
  const groups=new Map();
  const direction=order==='desc'?-1:1;
  const sorted=dates.sort((a,b)=>Number(!a.due)-Number(!b.due)||
    (a.due&&b.due?direction*(+a.due-+b.due):0)||
    (Number(a.task.createdAt)||0)-(Number(b.task.createdAt)||0));
  for(const item of sorted){
    const {task,due,key,deadline}=item;
    const isOverdue=!task.completed&&deadline!==null&&deadline<=+now;
    if(!task.completed&&deadline>+now)nextChange=Math.min(nextChange,deadline);
    const bucket=isOverdue?'overdue':key||'undated';
    if(!groups.has(bucket)){
      const year=due&&due.getFullYear()!==now.getFullYear()?due.getFullYear()+'年':'';
      const title=isOverdue?'逾期':!due?'未設期限':key===today?'今天':
        `${year}${due.getMonth()+1}月${due.getDate()}日　週${weekdays[due.getDay()]}`;
      groups.set(bucket,{id:bucket,title,tone:isOverdue?'overdue':due?'upcoming':'undated',items:[]});
    }
    groups.get(bucket).items.push(item);
  }
  const midnight=+new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
  const rank=order==='desc'?{overdue:1,upcoming:0,undated:2}:{overdue:0,upcoming:1,undated:2};
  return {groups:[...groups.values()].sort((a,b)=>rank[a.tone]-rank[b.tone]),nextChange:Math.min(nextChange,midnight)};
}
function taskDeadlineMarkup(group,mode){
  const groupKey=mode+':'+group.id;
  const open=taskGroupStates.get(groupKey)??group.id!=='undated';
  return `<details class="task-workspace-group" data-task-group="${groupKey}" data-deadline-tone="${group.tone}" ${open?'open':''}>
    <summary><span class="task-workspace-group-title">${group.title}</span><span class="task-workspace-progress">${group.items.length} 項</span><i data-lucide="chevron-down" aria-hidden="true"></i></summary>
    ${group.items.map(({task,due})=>{
      const category=state.categories.find(item=>item.id===task.category);
      const title=escapeHtml(task.text||'未命名任務');
      const date=due&&group.id==='overdue'?`${due.getMonth()+1}月${due.getDate()}日`:'';
      const time=due&&task.dueHasTime?formatTime(due):'';
      const deadline=[date,time].filter(Boolean).join(' ');
      const tag=category?`<span class="task-workspace-tag" style="--c:${safeCategoryColor(category.color)}">${escapeHtml(category.name)}</span>`:'';
      const meta=tag?`<span class="task-workspace-meta">${tag}</span>`:'';
      return `<div class="task-workspace-row${task.completed?' is-done':''}">
        <button type="button" class="task-workspace-check" role="checkbox" aria-checked="${Boolean(task.completed)}" aria-label="${title}" data-task-toggle="${escapeHtml(String(task.id))}"><span aria-hidden="true"><i data-lucide="check"></i></span></button>
        <button type="button" class="task-workspace-detail" data-task-detail="${escapeHtml(String(task.id))}">
          <span class="task-workspace-copy"><span class="task-workspace-title">${title}</span>${meta}</span>
          ${deadline?`<span class="task-workspace-deadline">${deadline}</span>`:''}
          <span class="task-desktop-cell">${tag||'—'}</span>
          <span class="task-desktop-cell">${due?dateKey(due).replaceAll('-','/'):'—'}</span>
          <span class="task-desktop-cell">${time||(due?'全日':'—')}</span>
        </button>
      </div>`;
    }).join('')}
  </details>`;
}

function taskDesktopSidebar(mode){
  return `<aside class="task-desktop-sidebar" aria-label="任務分組與分類">
    <h3>任務</h3>
    <div class="task-desktop-sidebar-tabs" role="group" aria-label="完成狀態">
      <button type="button" data-task-tab="active" aria-pressed="${mode==='active'}"><i data-lucide="square" aria-hidden="true"></i>待完成</button>
      <button type="button" data-task-tab="past" aria-pressed="${mode==='past'}"><i data-lucide="check-square" aria-hidden="true"></i>已完成</button>
    </div>
    <h3>分類</h3>
    <div class="task-desktop-categories" role="group" aria-label="篩選任務分類">
      <button type="button" data-task-category="" aria-pressed="${!taskFilters.category}">全部分類</button>
      ${state.categories.map(cat=>`<button type="button" data-task-category="${escapeHtml(cat.id)}" aria-pressed="${cat.id===taskFilters.category}"><span class="task-workspace-tag" style="--c:${safeCategoryColor(cat.color)}">${escapeHtml(cat.name)}</span></button>`).join('')}
    </div>
  </aside>`;
}

function updateTaskInspector(workspace,list,task){
  const inspector=workspace.querySelector('.task-desktop-inspector');
  selectedDesktopTask=task?String(task.id):'';
  list.querySelectorAll('[data-task-detail]').forEach(button=>{
    const selected=button.dataset.taskDetail===selectedDesktopTask;
    button.closest('.task-workspace-row').classList.toggle('is-selected',selected);
    button.setAttribute('aria-expanded',String(selected));
    button.setAttribute('aria-controls',inspector.id);
  });
  workspace.classList.toggle('has-inspector',Boolean(task));
  inspector.hidden=!task;
  if(!task){inspector.replaceChildren();return;}
  const category=state.categories.find(item=>item.id===task.category);
  const due=getTaskCounterDate(task);
  const counterModes=counterModesFor(task);
  const info=getTaskCounterInfo(task);
  inspector.innerHTML=`
    <header><h3 id="taskInspectorHeading">任務詳情</h3><button type="button" data-task-inspector-close aria-label="關閉任務詳情"><i data-lucide="x" aria-hidden="true"></i></button></header>
    <h4>${escapeHtml(task.text||'未命名任務')}</h4>
    <dl>
      <dt><i data-lucide="check-square" aria-hidden="true"></i>狀態</dt><dd><span class="task-inspector-status">${task.completed?'已完成':'待完成'}</span></dd>
      <dt><i data-lucide="tag" aria-hidden="true"></i>分類</dt><dd>${category?`<span class="task-workspace-tag" style="--c:${safeCategoryColor(category.color)}">${escapeHtml(category.name)}</span>`:'—'}</dd>
      <dt><i data-lucide="calendar" aria-hidden="true"></i>截止日期</dt><dd>${due?dateKey(due).replaceAll('-','/'):'—'}</dd>
      <dt><i data-lucide="clock" aria-hidden="true"></i>時間</dt><dd>${due?(task.dueHasTime?formatTime(due):'全日'):'—'}</dd>
      ${info&&counterModes.length?`<dt><i data-lucide="hourglass" aria-hidden="true"></i>事件計日</dt><dd>${counterModes.map(mode=>`<span>${mode==='up'?'正數':'倒數'} · ${counterValueText(info,mode)}</span>`).join('')}</dd>`:''}
    </dl>
    <footer>
      <button type="button" class="task-inspector-delete" data-task-inspector-delete><i data-lucide="trash-2" aria-hidden="true"></i>刪除</button>
      <button type="button" data-task-inspector-edit><i data-lucide="pencil" aria-hidden="true"></i>編輯</button>
    </footer>`;
  const dismiss=()=>{
    const opener=[...list.querySelectorAll('[data-task-detail]')].find(button=>button.dataset.taskDetail===selectedDesktopTask);
    updateTaskInspector(workspace,list,null);
    opener?.focus({preventScroll:true});
  };
  inspector.querySelector('[data-task-inspector-close]').onclick=dismiss;
  inspector.querySelector('[data-task-inspector-edit]').onclick=()=>openTaskEditor(task.id);
  inspector.querySelector('[data-task-inspector-delete]').onclick=()=>deleteTaskFromDetails(task.id);
  lucide.createIcons();
}

function mountTaskFilters(workspace,trigger){
  const dialog=workspace.querySelector('#taskFilterDialog');
  const form=dialog.querySelector('form');
  const category=form.elements.category;
  const start=form.elements.startDate,end=form.elements.endDate;
  const error=dialog.querySelector('[data-task-filter-error]');
  const write=filters=>{
    category.value=filters.category;
    form.elements.order.value=filters.order;
    start.value=filters.start.replace(/-/g,'/');
    end.value=filters.end.replace(/-/g,'/');
    error.textContent='';
  };
  [start,end].forEach(input=>bindTaskDateInput(input));
  trigger.onclick=()=>{
    write(taskFilters);
    dialog.showModal();
    dialog.querySelector('[data-task-filter-close]').focus({preventScroll:true});
  };
  dialog.querySelector('[data-task-filter-close]').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  dialog.querySelector('[data-task-filter-clear-dates]').onclick=()=>{
    start.value=end.value='';
    error.textContent='';
  };
  dialog.querySelector('[data-task-filter-reset]').onclick=()=>write(defaultTaskFilters);
  form.oninput=()=>{error.textContent='';};
  form.onsubmit=event=>{
    event.preventDefault();
    const readDate=field=>{
      const text=field.value.trim();
      if(!text)return '';
      const date=parseDateTimeInput(text);
      return date?dateKey(date):null;
    };
    const from=readDate(start),to=readDate(end);
    if(from===null||to===null){
      error.textContent='請輸入有效嘅日期。';
      (from===null?start:end).focus();
      return;
    }
    if(from&&to&&from>to){
      error.textContent='結束日期必須等於或遲於開始日期。';
      end.focus();
      return;
    }
    taskFilters={category:category.value,order:form.elements.order.value,start:from,end:to};
    try{localStorage.setItem(taskSortKey,taskFilters.order);}catch{}
    dialog.close();
    renderTasksView();
    document.getElementById('openTaskFilterBtn')?.focus({preventScroll:true});
  };
}

function renderTasksView(keepScroll=false){
  clearTimeout(taskListDeadlineTimer);
  const c=document.getElementById('calendarViewContainer'),tasks=state.tasks||[];
  const previousScroll=keepScroll?c.querySelector('.task-workspace-current')?.scrollTop||0:0;
  if(taskFilters.category&&!state.categories.some(cat=>cat.id===taskFilters.category))taskFilters.category='';
  const catOptions=state.categories.map(cat=>`<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.name)}</option>`).join('');
  const mode=state.taskViewMode==='past'?'past':state.taskViewMode==='add'?'add':'active';
  const {groups,nextChange}=taskDeadlineGroups(tasks,mode,taskFilters);
  let content='';
  if(mode==='add'){
    content=`<div class="flex-1 overflow-y-auto p-5 bg-white/30 dark:bg-ink-900/30">
      <div class="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-ink-900 border border-ink-100 dark:border-ink-800 shadow-sm p-5">
        <div class="flex items-center justify-between mb-5">
          <div><h3 class="text-lg font-extrabold">新增任務</h3><p class="text-xs text-ink-400 mt-1">設定任務內容、截止日期、時間與分類。</p></div>
          <button id="closeTaskAddTabBtn" type="button" class="w-9 h-9 rounded-xl border border-ink-200 dark:border-ink-700 text-ink-500 flex items-center justify-center hover:bg-ink-100 dark:hover:bg-ink-800" aria-label="返回任務清單"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div class="space-y-4">
          <div><label class="block text-[11px] font-bold text-ink-400 mb-1.5">任務名稱</label><input type="text" id="taskInput" placeholder="例如：完成數學作業" class="w-full px-4 py-3 text-sm rounded-xl border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-950 focus:outline-none focus:ring-2 focus:ring-brand-300"></div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div><label class="block text-[11px] font-bold text-ink-400 mb-1.5">截止日期（可選）</label><input type="text" id="taskDueDate" inputmode="text" autocomplete="off" placeholder="YYYY/MM/DD" maxlength="10" class="w-full px-3 py-3 text-sm rounded-xl border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-950" aria-label="截止日期（YYYY/MM/DD）"></div>
            <div><label class="block text-[11px] font-bold text-ink-400 mb-1.5">截止時間（可選）</label><input type="text" id="taskDueTime" inputmode="text" autocomplete="off" placeholder="HH:MM" maxlength="5" class="w-full px-3 py-3 text-sm rounded-xl border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-950" aria-label="截止時間（HH:MM）"></div>
            <div><label class="block text-[11px] font-bold text-ink-400 mb-1.5">分類</label><select id="taskCategory" class="w-full px-3 py-3 text-sm rounded-xl border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-950">${catOptions}</select></div>
          </div>
          <div id="taskAddCounterControl"></div>
          <div class="rounded-xl bg-ink-50 dark:bg-ink-800/60 p-3 text-xs text-ink-500">有截止日期的任務會同步顯示在日曆。</div>
          <div class="flex justify-end gap-2 pt-2"><button id="cancelTaskAddBtn" type="button" class="px-4 py-2.5 rounded-xl text-sm font-semibold text-ink-500 hover:bg-ink-100 dark:hover:bg-ink-800">取消</button><button id="addTaskBtn" type="button" class="px-5 py-2.5 rounded-xl bg-gradient-to-tr from-brand-600 to-fuchsia-500 text-white text-sm font-semibold shadow-sm">新增任務</button></div>
        </div>
      </div>
    </div>`;

  }else{
    const adjacent=mode==='past'?'active':'past';
    const page=(items,tab)=>{
      const empty=taskFilters.category||taskFilters.start||taskFilters.end?'沒有符合篩選條件嘅任務':tab==='past'?'沒有已完成任務':'沒有待完成任務';
      return items.length?items.map(group=>taskDeadlineMarkup(group,tab)).join(''):`<p class="task-workspace-empty">${empty}</p>`;
    };
    const preview=taskDeadlineGroups(tasks,adjacent,taskFilters).groups;
    const headings=`<div class="task-desktop-columns">
      <span></span><span>任務名稱</span><span>分類</span>
      <button type="button" data-task-column-sort aria-label="截止日期排序，目前${taskFilters.order==='asc'?'由早到晚':'由晚到早'}">截止日期 <span aria-hidden="true">${taskFilters.order==='asc'?'▲':'▼'}</span></button>
      <span>時間</span>
    </div>`;
    content=`<div class="task-workspace-pages"><div class="task-workspace-track">
      <div class="task-workspace-list task-workspace-current">${headings}${page(groups,mode)}</div>
      <div class="task-workspace-list task-workspace-adjacent ${mode==='active'?'is-previous':'is-next'}" inert aria-hidden="true">${page(preview,adjacent)}</div>
    </div></div>`;
  }

  c.innerHTML=`<div class="task-workspace${mode==='add'?'':' task-workspace-browser'}">
    ${mode==='add'?'':taskDesktopSidebar(mode)}
    <div class="task-workspace-bar">
      <div class="task-workspace-heading">
        <h2><i data-lucide="check-square" aria-hidden="true"></i>任務</h2>
        <button id="newTaskTabBtn" type="button" aria-label="新增任務"><i data-lucide="plus" aria-hidden="true"></i><span class="task-desktop-cell">新增任務</span></button>
      </div>
      ${mode==='add'?'':`<div class="task-workspace-controls">
        <div class="task-workspace-tabs" role="group" aria-label="完成狀態">
          <button type="button" data-task-tab="active" aria-pressed="${mode==='active'}">待完成</button>
          <button type="button" data-task-tab="past" aria-pressed="${mode==='past'}">已完成</button>
        </div>
        <button id="openTaskFilterBtn" type="button" class="task-filter-trigger" aria-haspopup="dialog" data-active="${Boolean(taskFilters.category||taskFilters.start||taskFilters.end||taskFilters.order==='desc')}"><i data-lucide="sliders-horizontal" aria-hidden="true"></i>篩選</button>
      </div>`}
    </div>${content}
    ${mode==='add'?'':`<aside id="desktopTaskInspector" class="task-desktop-inspector" aria-labelledby="taskInspectorHeading" hidden></aside><dialog id="taskFilterDialog" aria-labelledby="taskFilterTitle">
      <form class="task-filter-form">
        <div class="task-filter-handle" aria-hidden="true"></div>
        <header><h3 id="taskFilterTitle">篩選</h3><button type="button" data-task-filter-close aria-label="關閉篩選"><i data-lucide="x" aria-hidden="true"></i></button></header>
        <label class="task-filter-category"><span>分類</span><select name="category"><option value="">全部分類</option>${catOptions}</select></label>
        <fieldset class="task-filter-order"><legend>截止時間排序</legend>
          <label><input type="radio" name="order" value="asc">由早到晚</label>
          <label><input type="radio" name="order" value="desc">由晚到早</label>
        </fieldset>
        <div class="task-filter-range">
          <div><span>截止日期範圍</span><button type="button" data-task-filter-clear-dates>不限日期</button></div>
          <div class="task-filter-dates">
            <label for="taskFilterStart">開始日期<input id="taskFilterStart" name="startDate" type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="YYYY/MM/DD"></label>
            <label for="taskFilterEnd">結束日期<input id="taskFilterEnd" name="endDate" type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="YYYY/MM/DD"></label>
          </div>
          <p data-task-filter-error role="alert"></p>
        </div>
        <footer><button type="button" data-task-filter-reset>重設</button><button type="submit">套用</button></footer>
      </form>
    </dialog>`}</div>`;

  lucide.createIcons();
  c.querySelectorAll('[data-task-tab]').forEach(btn=>btn.addEventListener('click',()=>selectTaskTab(btn.dataset.taskTab)));
  document.getElementById('newTaskTabBtn').onclick=()=>{
    if(mode!=='add'){selectedDesktopTask='';state.taskViewMode='add';renderTasksView();}
    document.getElementById('taskInput')?.focus();
  };
  if(mode==='add'){
    const back=()=>{state.taskViewMode='active';renderTasksView();};
    document.getElementById('closeTaskAddTabBtn').onclick=back;
    document.getElementById('cancelTaskAddBtn').onclick=back;
    const readModes=mountTaskCounterControl(document.getElementById('taskAddCounterControl'));
    const addTask=()=>{
      const value=id=>document.getElementById(id).value;
      let fields;
      try{fields=readTaskEditValues(value('taskInput'),value('taskDueDate'),value('taskDueTime'),value('taskCategory')||state.categories[0]?.id);}
      catch(error){showToast(error.message);return;}
      const createdAt=Date.now();
      state.tasks.push({id:`task_${createdAt}`,...fields,completed:false,createdAt,counterModes:readModes()});
      saveTasks();
      state.taskViewMode='active';
      renderAll();
    };
    document.getElementById('addTaskBtn').onclick=addTask;
    document.getElementById('taskInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229)addTask();});
    bindTaskDateInput(document.getElementById('taskDueDate'));
    bindAutoDateTimeInput(document.getElementById('taskDueTime'),'time');
    return;
  }

  const workspace=c.querySelector('.task-workspace');
  const list=c.querySelector('.task-workspace-current');
  list.scrollTop=previousScroll;
  const viewport=c.querySelector('.task-workspace-pages');
  bindHorizontalPageDrag(viewport,viewport.firstElementChild,{
    movingClass:'is-moving-tasks',
    canDrag:()=>state.view==='tasks'&&state.taskViewMode!=='add'&&!taskDesktopMedia().matches,
    allowDirection:direction=>direction===(mode==='active'?-1:1),
    commit:direction=>selectTaskTab(direction<0?'past':'active')
  });
  mountTaskFilters(c,document.getElementById('openTaskFilterBtn'));
  list.querySelectorAll('[data-task-group]').forEach(group=>{
    group.ontoggle=()=>{if(group.isConnected)taskGroupStates.set(group.dataset.taskGroup,group.open);};
  });
  const findTask=id=>state.tasks.find(task=>String(task.id)===id);
  const visibleTask=groups.flatMap(group=>group.items).find(({task})=>String(task.id)===selectedDesktopTask)?.task;
  if(visibleTask)updateTaskInspector(workspace,list,visibleTask);
  else selectedDesktopTask='';
  workspace.querySelectorAll('[data-task-category]').forEach(button=>button.onclick=()=>{
    taskFilters.category=button.dataset.taskCategory;
    renderTasksView();
    workspaceFocus('[data-task-category][aria-pressed="true"]');
  });
  list.querySelector('[data-task-column-sort]').onclick=()=>{
    taskFilters.order=taskFilters.order==='asc'?'desc':'asc';
    try{localStorage.setItem(taskSortKey,taskFilters.order);}catch{}
    renderTasksView(true);
    workspaceFocus('[data-task-column-sort]');
  };
  function workspaceFocus(selector){c.querySelector(selector)?.focus({preventScroll:true});}
  list.querySelectorAll('[data-task-detail]').forEach(button=>button.onclick=()=>{
    const task=findTask(button.dataset.taskDetail);
    if(!task)return;
    if(taskDesktopMedia().matches)updateTaskInspector(workspace,list,task);
    else openTaskDetails(task.id);
  });
  workspace.onkeydown=event=>{
    if(event.key==='Escape'&&selectedDesktopTask&&taskDesktopMedia().matches&&!event.target.closest('dialog')){
      const opener=[...list.querySelectorAll('[data-task-detail]')].find(button=>button.dataset.taskDetail===selectedDesktopTask);
      updateTaskInspector(workspace,list,null);
      opener?.focus({preventScroll:true});
    }
  };
  list.querySelectorAll('[data-task-toggle]').forEach(button=>button.onclick=()=>{
    const task=findTask(button.dataset.taskToggle);
    if(!task)return;
    const keyboard=button.matches(':focus-visible');
    task.completed=!task.completed;
    task.completedAt=task.completed?Date.now():null;
    saveTasks();
    renderAll();
    if(keyboard)c.querySelector('.task-workspace-current [data-task-toggle], [data-task-tab][aria-pressed="true"]')?.focus({preventScroll:true});
  });
  const refresh=()=>{
    if(state.view!=='tasks'||state.taskViewMode==='add')return;
    if(viewport.classList.contains('is-moving-tasks')||document.querySelector('dialog[open]')||!document.getElementById('taskEditDialog').classList.contains('hidden')
      ||!document.getElementById('taskReadModal').classList.contains('hidden')){
      taskListDeadlineTimer=setTimeout(refresh,1000);
      return;
    }
    renderTasksView(true);
  };
  taskListDeadlineTimer=setTimeout(refresh,Math.max(250,nextChange-Date.now()));
}
