import {today,nights} from './rules.mjs'
import {dates,day,duration,money} from './view.mjs'
import {icon} from './icons.mjs'

const iso=d=>d.toISOString().slice(0,10)
const plus=(date,n)=>iso(new Date(Date.parse(date)+86400000*n))
const first=date=>date.slice(0,7)+'-01'
const monthTitle=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'})
const fullDate=new Intl.DateTimeFormat('ru-RU',{dateStyle:'full',timeZone:'UTC'})
const weekdays=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(n=>'<span aria-hidden="true">'+n+'</span>').join('')
const selector=date=>'[data-day="'+date+'"]'

function shiftMonth(date,step){
  const d=new Date(date)
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+step+1,0))
  last.setUTCDate(Math.min(d.getUTCDate(),last.getUTCDate()))
  return iso(last)
}

function weekend(now,free){
  const friday=plus(now,(5-new Date(now).getUTCDay()+7)%7)
  for(let i=0;i<8;i++){
    const start=plus(friday,7*i)
    if(free(start,plus(start,2)))return start
  }
}

export function calendar(dialog,state,free,apply,rate){
  const root=dialog.querySelector('.calendar')
  const find=s=>root.querySelector(s)
  const narrow=matchMedia('(max-width:760px)')
  let {start:a,end:b}=state
  let from=first(a&&a>=today()?a:today()),previous=''
  root.innerHTML=`<div class="cal-head">
    <button class="circle" data-prev-month aria-label="Предыдущий месяц">${icon('left')}</button>
    <div role="status" aria-atomic="true"><strong></strong><div class="cal-note"></div></div>
    <button class="circle" data-next-month aria-label="Следующий месяц">${icon('right')}</button>
    </div><div class="months"></div>
    <button class="cal-weekend" data-weekend></button>
    <div class="row"><button class="clean" data-clear>Сбросить</button>
    <button class="primary" data-apply-dates>Готово</button></div>`
  const months=find('.months'),quick=find('[data-weekend]'),done=find('[data-apply-dates]')
  const valid=()=>!a||a>=today()&&free(a,b||plus(a,1))
  function focusDay(button,focus=true,background=false){
    find('[data-day][tabindex="0"]')?.setAttribute('tabindex','-1')
    button.tabIndex=0
    if(focus)button.focus({preventScroll:background})
  }
  function render(focus,background=false){
    const now=today(),ok=valid(),count=nights(a,b)
    if(from<first(now))from=first(now)
    const active=document.activeElement
    const cursor=active.dataset.day||find('[data-day][tabindex="0"]')?.dataset.day
    const price=typeof rate==='function'?rate():rate
    const note=!ok?'Даты недоступны. Выберите другие.':count?
      duration(count)+(price?' за '+money(price*count):''):
      a?'Выберите день выезда':'Время Магадана'
    const title=a?b?dates(a,b):'Заезд '+day(a):'Выберите день заезда'
    if(find('strong').textContent!==title)find('strong').textContent=title
    if(find('.cal-note').textContent!==note)find('.cal-note').textContent=note
    find('.cal-note').classList.toggle('error',!ok)
    done.disabled=!ok||!!a&&!count
    find('[data-prev-month]').disabled=from===first(now)
    const friday=weekend(from>now?from:now,free)
    quick.hidden=!friday
    if(friday&&quick.dataset.weekend!==friday){
      quick.dataset.weekend=friday
      quick.textContent='На выходные, '+dates(friday,plus(friday,2))
    }
    function month(start){
      const monthName=monthTitle.format(new Date(start))
      let out=`<div class="month" role="group" aria-label="${monthName}">${monthName}<div class="days">${weekdays}${'<b></b>'.repeat((new Date(start).getUTCDay()+6)%7)}`
      for(let date=start;first(date)===start;date=plus(date,1)){
        const chosen=ok&&(date===a||date===b)
        // Выезд возможен в день чужого заезда. Ночь после выезда в бронь не входит.
        const checkout=ok&&a&&!b&&date>a
        const usable=date>=now&&(chosen||free(checkout?a:date,checkout?date:plus(date,1)))
        const cls=chosen?'chosen '+(date===a?'arrival':'departure'):ok&&a&&date>a&&date<b?'between':''
        const label=fullDate.format(new Date(date))+(chosen?(date===a?', заезд':', выезд'):'')
        out+=`<button data-day="${date}" tabindex="-1" aria-pressed="${chosen}" aria-label="${label}" class="${cls}"
          ${date===now?'aria-current="date"':''} ${usable?'':'aria-disabled="true"'}>${Number(date.slice(-2))}</button>`
      }
      return out+'</div></div>'
    }
    const markup=month(from)+(narrow.matches?'':month(shiftMonth(from,1)))
    if(markup!==previous){
      months.innerHTML=markup
      previous=markup
      if(!background&&focus?.includes('month')&&matchMedia('(prefers-reduced-motion: no-preference)').matches)
        months.animate([{transform:'translateX('+(focus.includes('next')?10:-10)+'px)',opacity:.5},{transform:'none',opacity:1}],{duration:175,easing:'ease-out'})
    }
    const wanted=focus&&find(focus)
    const current=wanted?.dataset.day?wanted:find(selector(cursor))||find(selector(a))
    const dayButton=current||find('[data-day]:not([aria-disabled])')||find('[aria-current]')||find('[data-day]')
    const focusGrid=active.dataset.day||wanted?.dataset.day||active.disabled||active.hidden
    focusDay(dayButton,!!focusGrid,background)
    if(wanted&&!wanted.dataset.day&&!wanted.disabled)wanted.focus()
  }
  function resize(){
    if(!root.isConnected||!dialog.open)return
    const cursor=find('[data-day][tabindex="0"]')?.dataset.day
    if(narrow.matches&&cursor)from=first(cursor)
    // CSS может скрыть второй месяц до события change и вернуть фокус на body.
    render(cursor&&document.activeElement===document.body?selector(cursor):null)
  }
  narrow.addEventListener('change',resize)
  dialog.addEventListener('close',()=>narrow.removeEventListener('change',resize),{once:true})
  root.onkeydown=event=>{
    const date=event.target.dataset.day
    if(!date||event.altKey||event.ctrlKey||event.metaKey)return
    const dow=(new Date(date).getUTCDay()+6)%7
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-dow,End:6-dow}[event.key]
    const page={PageUp:-1,PageDown:1}[event.key]
    if(delta===undefined&&!page)return
    event.preventDefault()
    let next=page?shiftMonth(date,page):plus(date,delta)
    if(next<today())next=today()
    const button=find(selector(next))
    if(button)return focusDay(button)
    from=first(next)
    render(selector(next))
  }
  root.onclick=event=>{
    const btn=event.target.closest('button')
    if(!btn||btn.disabled||btn.hasAttribute('aria-disabled'))return
    const date=btn.dataset.day
    if(date){
      if(a&&!b&&date>a&&valid())b=date
      else if(date>=today()&&free(date,plus(date,1))){a=date;b=''}
      render(selector(date))
    }else if(btn===quick){
      a=btn.dataset.weekend;b=plus(a,2);from=first(a)
      render(selector(a))
    }else if(btn.hasAttribute('data-clear')){
      a=b=''
      render('[data-clear]')
    }else if(btn===done){
      if(valid())apply(a,b)
      else render()
    }else{
      const forward=btn.hasAttribute('data-next-month')
      from=shiftMonth(from,forward?1:-1)
      render(forward?'[data-next-month]':'[data-prev-month]')
    }
  }
  render(selector(a||today()))
  return render
}
