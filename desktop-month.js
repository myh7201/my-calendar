const holidayIllustrationGroups = [
  ["spring", ["立春", "雨水", "驚蟄", "春分", "清明", "穀雨"]],
  ["summer", ["立夏", "小滿", "芒種", "夏至", "小暑", "大暑"]],
  ["autumn", ["立秋", "處暑", "白露", "秋分", "寒露", "霜降"]],
  ["winter", ["立冬", "小雪", "大雪", "冬至", "小寒", "大寒"]],
  ["traditional-a", ["除夕", "農曆新年", "元宵節", "龍抬頭", "寒食節", "上巳節", "佛誕"]],
  ["traditional-b", ["端午節", "七夕", "中元節", "中秋節", "重陽節", "臘八節", "小年"]],
  ["hong-kong-a", ["元旦", "農曆年假期", "耶穌受難節", "耶穌受難節翌日", "復活節星期一", "勞動節", "香港特別行政區成立紀念日"]],
  ["hong-kong-b", ["中秋節翌日", "國慶日", "聖誕節", "聖誕節後第一個周日", "清明節補假", "佛誕補假", "重陽節補假", "增補公眾假期"]],
];
const holidayThemes = new Map();
holidayIllustrationGroups.forEach(([group,names])=>{
  names.forEach((name,index)=>{
    const image=`./holiday-art/${group}-${index+1}.webp`;
    holidayThemes.set(name,{
      name,
      compactImage:name==='聖誕節'?'./holiday-art/christmas-panorama.webp':image
    });
  });
});

const holidayAliases = new Map(Object.entries({
  '春節':'農曆新年','農曆年':'農曆新年','新春':'農曆新年',
  '農曆年初一':'農曆新年','農曆新年初一':'農曆新年','正月初一':'農曆新年','農曆年初二':'農曆年假期',
  '農曆年初三':'農曆年假期','農曆年初四':'農曆年假期','元宵':'元宵節','清明節':'清明',
  '端午':'端午節','七夕節':'七夕','中元':'中元節','中秋':'中秋節','重陽':'重陽節',
  '臘八':'臘八節','冬節':'冬至','一月一日':'元旦','元旦日':'元旦','五一勞動節':'勞動節',
  '香港回歸紀念日':'香港特別行政區成立紀念日','香港特區成立紀念日':'香港特別行政區成立紀念日',
  '聖誕節後第一個平日':'聖誕節後第一個周日','聖誕節後第一個週日':'聖誕節後第一個周日',
  '清明節翌日':'清明節補假','佛誕翌日':'佛誕補假','重陽節翌日':'重陽節補假',
  '復活節星期一翌日':'復活節星期一','增補公眾假期':'增補公眾假期',
  "newyear'sday":'元旦',"lunarnewyear'sday":'農曆新年','chinesenewyear':'農曆新年',
  'goodfriday':'耶穌受難節','thedayfollowinggoodfriday':'耶穌受難節翌日',
  'eastermonday':'復活節星期一','labourday':'勞動節','nationalday':'國慶日',
  'christmasday':'聖誕節','thefirstweekdayafterchristmasday':'聖誕節後第一個周日'
}));
const simplifiedHolidayCharacters = {
  农:'農',历:'曆',节:'節',惊:'驚',蛰:'蟄',谷:'穀',满:'滿',种:'種',处:'處',龙:'龍',头:'頭',阳:'陽',腊:'臘',
  诞:'誕',劳:'勞',动:'動',别:'別',区:'區',纪:'紀',国:'國',庆:'慶',圣:'聖',难:'難',复:'復',
  众:'眾',补:'補',斋:'齋',后:'後',个:'個'
};
function normalizeHolidayLabel(title) {
  return String(title||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,'')
    .replace(/./gu,char=>simplifiedHolidayCharacters[char]||char);
}
function holidayTheme(title) {
  const key=normalizeHolidayLabel(title);
  return holidayThemes.get(holidayAliases.get(key)||key);
}
function isIllustratedHoliday(category) {
  const name=String(state.categories.find(item=>item.id===category)?.name||'');
  return category===HOLIDAY_CAT_ID||/^(節假日|节假日|公眾假期|公众假期)$/.test(name.trim());
}
function eventHolidayTheme(event) {
  if(!isIllustratedHoliday(event.category)||event.holidayArtworkMode==='off')return;
  return event.holidayArtworkMode==='manual'
    ? holidayThemes.get(event.holidayArtworkId)
    : holidayTheme(event.title);
}
function lunarDayThemes(date) {
  const entries=new Map();
  const add=(name,kind)=>{
    const theme=holidayTheme(name);
    if(theme&&!entries.has(theme.name))entries.set(theme.name,{...theme,kind});
  };
  add(getSolarTerm(date),'二十四節氣');
  add(getLunarFestival(date),'傳統節日');
  if(typeof Solar==='undefined')return [...entries.values()];
  try {
    const lunar=cachedLunar(date);
    const month=lunar.getMonth(),day=lunar.getDay();
    const extras={'2-2':'龍抬頭','3-3':'上巳節','4-8':'佛誕','7-15':'中元節','12-23':'小年'};
    add(extras[month+'-'+day],'傳統節日');
    const tomorrow=new Date(date);
    tomorrow.setDate(tomorrow.getDate()+1);
    if(holidayTheme(getSolarTerm(tomorrow))?.name==='清明')add('寒食節','傳統節日');
  } catch(error) {
    console.warn('無法顯示農曆節日插畫',error);
  }
  return [...entries.values()];
}
let desktopMonthOpenDate='';
const desktopMonthLayout=()=>window.matchMedia('(min-width: 1024px)').matches;

function desktopMonthOverflow(items,visibleCount){
  return items.slice(visibleCount).filter(item=>item._isTask||!isIllustratedHoliday(item.category)).length;
}

function desktopDayMarkup(date,events,tasks){
  const weekdays=['日','一','二','三','四','五','六'];
  const lunar=lunarDayThemes(date);
  const usedArt=new Set(lunar.map(theme=>theme.name));
  const artwork=theme=>`<span class="desktop-day-art" aria-hidden="true"><img src="${theme.compactImage}" alt=""></span>`;
  const copy=(title,subtitle)=>`<span class="desktop-day-copy"><strong>${escapeHtml(title)}</strong>${subtitle?`<small>${escapeHtml(subtitle)}</small>`:''}</span>`;
  const color=item=>safeCategoryColor(getCat(item.category).color);
  const sortedTasks=[...tasks].sort((a,b)=>Number(Boolean(a._taskCompleted))-Number(Boolean(b._taskCompleted))||
    new Date(a._occStart)-new Date(b._occStart));
  return `
    <header><h2 id="desktopDayTitle">${date.getMonth()+1}月${date.getDate()}日 週${weekdays[date.getDay()]}</h2>
      <button type="button" data-desktop-day-close aria-label="關閉當日詳情"><i data-lucide="x" aria-hidden="true"></i></button>
    </header>
    <div class="desktop-day-scroll">
      ${lunar.map(theme=>`<div class="desktop-day-row illustrated lunar">${artwork(theme)}${copy(theme.name,theme.kind)}</div>`).join('')}
      <section aria-labelledby="desktopDayEventsTitle">
        <h3 id="desktopDayEventsTitle">事件</h3>
        ${events.length?events.map((event,index)=>{
          const holiday=isIllustratedHoliday(event.category);
          const theme=eventHolidayTheme(event);
          const illustrated=theme&&!usedArt.has(theme.name);
          if(illustrated)usedArt.add(theme.name);
          const start=formatTime(event._occStart),end=formatTime(event._occEnd);
          return `<button type="button" class="desktop-day-row${illustrated?' illustrated':''}" data-desktop-day-event="${index}" style="--day-color:${color(event)}">
            ${illustrated?artwork(theme):''}
            ${copy(event.title,holiday?'公眾假期':event.location)}
            <span class="desktop-day-time">${event.allDay?'全日':start===end?start:`${start}–${end}`}</span>
          </button>`;
        }).join(''):'<p class="desktop-day-empty">當天沒有事件</p>'}
      </section>
      ${sortedTasks.length?`<section aria-labelledby="desktopDayTasksTitle">
        <h3 id="desktopDayTasksTitle">當天任務</h3>
        ${sortedTasks.map(task=>`<div class="desktop-day-task${task._taskCompleted?' is-done':''}" style="--day-color:${color(task)}">
          <input type="checkbox" data-desktop-day-task-check="${escapeHtml(task._taskId)}" aria-label="${escapeHtml(task.title)}" ${task._taskCompleted?'checked':''}>
          <button type="button" data-desktop-day-task="${escapeHtml(task._taskId)}">${escapeHtml(task.title)}</button>
          ${task.allDay?'':`<time class="desktop-day-time">截止 ${formatTime(task._occStart)}</time>`}
        </div>`).join('')}
      </section>`:''}
    </div>
  `;
}

function mountDesktopDayPane(root,items){
  const pane=root.querySelector('.desktop-day-pane');
  const date=parseDateKey(desktopMonthOpenDate);
  const lunarNames=new Set(lunarDayThemes(date).map(theme=>theme.name));
  const events=items.filter(item=>!item._isTask&&!(isIllustratedHoliday(item.category)&&lunarNames.has(holidayTheme(item.title)?.name)))
    .sort((a,b)=>Number(Boolean(b.allDay))-Number(Boolean(a.allDay))||new Date(a._occStart)-new Date(b._occStart));
  pane.innerHTML=desktopDayMarkup(date,events,items.filter(item=>item._isTask));
  pane.querySelector('[data-desktop-day-close]').onclick=closeDesktopDayPane;
  pane.querySelectorAll('[data-desktop-day-event]').forEach(button=>button.onclick=()=>openEventDetailModal(events[Number(button.dataset.desktopDayEvent)]));
  pane.querySelectorAll('[data-desktop-day-task]').forEach(button=>button.onclick=()=>{
    const task=state.tasks.find(item=>String(item.id)===button.dataset.desktopDayTask);
    if(task)openTaskDetails(task.id);
  });
  pane.querySelectorAll('[data-desktop-day-task-check]').forEach(input=>input.onchange=()=>{
    const id=input.dataset.desktopDayTaskCheck;
    const task=state.tasks.find(item=>String(item.id)===id);
    if(!task)return;
    task.completed=input.checked;
    task.completedAt=task.completed?Date.now():null;
    saveTasks();
    renderAll();
    [...root.querySelectorAll('[data-desktop-day-task-check]')].find(item=>item.dataset.desktopDayTaskCheck===id)?.focus({preventScroll:true});
  });
}

function closeDesktopDayPane(){
  if(!desktopMonthOpenDate)return;
  const key=desktopMonthOpenDate;
  desktopMonthOpenDate='';
  if(state.view!=='month')return;
  renderMainView();
  document.querySelector(`.cell-day[data-date="${key}"]`)?.focus({preventScroll:true});
}

function selectDesktopMonthDate(key){
  const date=parseDateKey(key);
  if(Number.isNaN(+date))return;
  desktopMonthOpenDate=dateKey(date);
  state.monthDateSelected=true;
  state.currentDate=date;
  state.miniDate=new Date(date);
  renderAll();
  document.querySelector('[data-desktop-day-close]')?.focus({preventScroll:true});
}
