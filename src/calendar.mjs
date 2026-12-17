import {today,nights} from './rules.mjs'
import {dates,day} from './view.mjs'
import {icon} from './icons.mjs'

const iso=d=>d.toISOString().slice(0,10)
const plus=(dt,n)=>iso(new Date(Date.parse(dt)+86400000*n))
const monthTitle=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'})
export function calendar(dialog,state,free,apply){
  let {start:a,end:b}=state
  const now=today()
  if(a<now)a=b=''
  const base=new Date((a||now).slice(0,7)+'-01T00:00:00Z')
  let offset=0
  let previous=''
  function render(focus,background=false){
    const from=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+offset,1))
    function month(index){
      const first=new Date(Date.UTC(from.getUTCFullYear(),from.getUTCMonth()+index,1))
      let out=`<div class="month">${monthTitle.format(first)}<div class="days">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(n=>'<span>'+n+'</span>').join('')}${'<b></b>'.repeat((first.getUTCDay()+6)%7)}`
      for(let d=new Date(first);d.getUTCMonth()===first.getUTCMonth();d.setUTCDate(d.getUTCDate()+1)){
        const date=iso(d), selected=date===a||date===b
        const usable=date>=now&&(a&&!b&&date>a?free(a,date):free(date,plus(date,1)))
        out+=`<button data-day="${date}" aria-pressed="${selected}" aria-label="${day(date,true)}" class="${selected?'chosen':a&&date>a&&date<b?'between':''}" ${usable?'':'disabled'}>${d.getUTCDate()}</button>`
      }
      return out+'</div></div>'
    }
    const markup=`<div class="cal-head"><button class="circle" data-prev-month aria-label="Предыдущий месяц" ${iso(from).slice(0,7)<=now.slice(0,7)?'disabled':''}>${icon('left')}</button>
      <strong aria-live="polite">${a?b?dates(a,b):day(a)+' — выезд':'Выберите заезд'}</strong>
      <button class="circle" data-next-month aria-label="Следующий месяц">${icon('right')}</button></div>
      <div class="months">${month(0)}${month(1)}</div>
      <p class="hint">${a&&!b?'Теперь выберите день выезда.':'Зачёркнутые даты недоступны. Время местное, Магадан.'}</p>
      <div class="row"><button class="clean" data-clear>Сбросить</button><button class="primary" data-apply-dates ${a&&!nights(a,b)?'disabled':''}>Готово</button></div>`
    if(previous===markup)return
    previous=markup
    dialog.querySelector('.calendar').innerHTML=markup
    if(!background&&focus?.includes('month')&&matchMedia('(prefers-reduced-motion: no-preference)').matches)
      dialog.querySelector('.months').animate([{transform:'translateX('+(focus.includes('next')?10:-10)+'px)',opacity:.5},{transform:'none',opacity:1}],{duration:175,easing:'ease-out'})
    if(focus)dialog.querySelector(focus)?.focus({preventScroll:true})
  }
  dialog.querySelector('.calendar').onclick=event=>{
    const btn=event.target.closest('button')
    if(!btn)return
    const date=btn.dataset.day
    if(date){
      if(!a||b||date<=a){a=date;b=''}else b=date
      render(`[data-day="${date}"]`)
    }else if(btn.hasAttribute('data-clear')){a=b='';render('[data-clear]')}
    else if(btn.hasAttribute('data-apply-dates'))apply(a,b)
    else if(btn.hasAttribute('data-prev-month')){offset--;render('[data-prev-month]')}
    else if(btn.hasAttribute('data-next-month')){offset++;render('[data-next-month]')}
  }
  render()
  return render
}
