import {coastline,collectionArt} from './coast.mjs'
import {homes} from './data.mjs'
import {createStore,today,nights} from './store.mjs'
import {e,money,persons,duration,dates,day,card,detail,pic,gallery,url,plural} from './view.mjs'
import {icon as i} from './icons.mjs'
import {guestIntent,withoutGuestIntent,suggest} from './search.mjs'
import {fromQuery,matching,selection,readFilters,filterForm,watchFilters} from './filters.mjs'
import {places} from './places.mjs'
import {calendar} from './calendar.mjs'

const $=s=>document.querySelector(s)
const {page,place,home}=document.body.dataset
const qs=new URLSearchParams(location.search)
const propertyId=home||qs.get('id')
const root=$('#content'), popup=$('#popup')
const onPC=location.hostname==='127.0.0.1'
function preference(key,value,local=false){
  try{
    const mem=local?localStorage:sessionStorage
    if(value!==undefined)mem.setItem('buhta:'+key,JSON.stringify(value))
    return JSON.parse(mem.getItem('buhta:'+key))??null
  }catch{return null}
}
let server=onPC||preference('connected')===true
let store,current,adminUpdate,repaintCalendar,repaintFilters,toastTimer,guestCount,updating,checkout,continued
let accountKey='',lastTrips='',lastResults='',lastHome='',lastSaved='',dayShown=today()
const motion=matchMedia('(prefers-reduced-motion: no-preference)')
function glide(el,frames,duration=200){
  if(!motion.matches||!el?.animate)return
  return el.animate(frames,{duration,easing:'cubic-bezier(.18,.67,.22,1)'})
}
const state=fromQuery(qs)
const found=(s=state)=>matching(listings(),s,place,(id,a,b)=>store.available(id,a,b))
function updateGuests(n){
  state.guests=n
  if(!state.pick&&guestIntent(state.q)&&guestIntent(state.q)!==n){
    state.q=withoutGuestIntent(state.q)
    if($('#query'))$('#query').value=state.q
  }
}
function carryStay(parent){
  const stay=new URLSearchParams()
  if(state.start){stay.set('start',state.start);stay.set('end',state.end)}
  if(state.guests!==2)stay.set('guests',state.guests)
  for(const link of parent.querySelectorAll('.linklist a,a[data-stay],a[href="izbrannoe/"]')){
    link.dataset.stay??=link.getAttribute('href')
    link.setAttribute('href',link.dataset.stay+(stay.size?'?'+stay:''))
  }
}
const savedKey=()=>'favs:'+(server?'pc:':'demo:')+(store.user()?.login||'guest')
const saved=()=>new Set(preference(savedKey(),undefined,true)||[])
const listings=()=>store.listings().filter(h=>h.active)
function saveQuery(){
  const params=new URLSearchParams()
  if(!home&&propertyId&&page==='detail')params.set('id',propertyId)
  for(const k of ['q','pick','guests','start','end','min','max','rooms','type','sort','auto'])
    if(state[k]&&!(k==='guests'&&state.guests===2))params.set(k,state[k])
  state.features.forEach(f=>params.append('feature',f))
  const path=location.pathname+(params.size?'?'+params:'')
  if(location.pathname+location.search!==path)history.pushState(null,'',path)
}
function toast(text){
  const el=$('#notice')
  el.textContent=text;el.hidden=false;clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.hidden=true,3500)
}
function modal(title,contents,cls=''){
  repaintCalendar=repaintFilters=null
  const replacing=popup.open
  popup.className=cls
  popup.innerHTML=`<button class="close" aria-label="Закрыть" data-action="close">${i('close',23)}</button>
    <h2 id="dialog-title" class="${cls==='viewer'?'sr':''}">${e(title)}</h2>${contents}<div role="alert" class="error"></div>`
  carryStay(popup)
  if(!replacing)popup.showModal()
  else glide(popup,[{opacity:.72,transform:'translateY(5px)'},{opacity:1,transform:'none'}],145)
  popup.scrollTop=0
  if(cls==='refine')popup.querySelector('.close').focus({preventScroll:true})
  else popup.querySelector('[data-focus],input:not([type=checkbox]),select')?.focus({preventScroll:true})
}
function fail(err){
  if(popup.open){
    const box=popup.querySelector('.error')
    box.textContent=err.message||String(err); box.scrollIntoView({block:'nearest'})
  }else toast(err.message||String(err))
}
function empty(title,text,button){
  return `<section class="empty">${coastline(page==='izbrannoe'?'saved':page)}<h2>${e(title)}</h2><p>${e(text)}</p>${button}</section>`
}
const catalogLink='<a href="./" class="primary">К выбору жилья</a>'
const loginBtn='<button class="primary" data-action="account">Войти</button>'
const manageLink='<a href="admin/" class="primary">Открыть админку</a>'
const close=()=>popup.close()
function results(){
  const list=found()
  const sort={low:(a,b)=>a.price-b.price,high:(a,b)=>b.price-a.price,area:(a,b)=>b.size-a.size,many:(a,b)=>b.guests-a.guests}
  if(Object.hasOwn(sort,state.sort))list.sort(sort[state.sort])
  const filters=selection(state),count=plural(list.length,'вариант','варианта','вариантов')
  const favorites=saved()
  const key=JSON.stringify([list,state])
  if(lastResults===key){
    for(const el of $('#grid').querySelectorAll('[data-fav]')){
      const liked=favorites.has(el.dataset.fav)
      if(el.getAttribute('aria-pressed')!==String(liked)){
        el.setAttribute('aria-pressed',String(liked))
        el.setAttribute('aria-label',(liked?'Убрать из избранного':'В избранное')+' — '+el.closest('article').querySelector('h3').textContent)
      }
    }
    return
  }
  const preserve=$('#grid')?.querySelector('.listing:focus-within [data-fav]:focus')?.dataset.fav
  const animate=!!lastResults
  lastResults=key
  $('#heading').textContent=filters.html?'Найдено: '+count:place||state.sort?'Варианты жилья':'Популярное жильё'
  const filterButton=$('[data-action="filters"]')
  filterButton.dataset.count=filters.count||''
  filterButton.setAttribute('aria-label',filters.count?'Фильтры, выбрано '+filters.count:'Фильтры')
  $('#total').textContent=count
  $('#applied').innerHTML=filters.html
  // Оставляем сгенерированные при сборке карточки при первом открытии демокаталога.
  const initial=!server&&!animate&&!filters.html&&!state.sort&&!favorites.size&&
    list.length===$('#grid').childElementCount&&list.every((h,index)=>h.id===$('#grid').children[index].dataset.id&&JSON.stringify(h)===JSON.stringify(homes.find(item=>item.id===h.id)))
  if(!initial)$('#grid').innerHTML=list.map(h=>card(h,favorites.has(h.id),state)).join('')||
    empty('Не нашли подходящего жилья','Попробуйте другие даты или уберите часть фильтров.',place?catalogLink:'<button data-action="reset" class="primary">Показать всё жильё</button>')
  if(preserve)document.querySelector('[data-fav="'+preserve+'"]')?.focus({preventScroll:true})
  if(animate)glide($('#grid'),[{opacity:.5,transform:'translateY(7px)'},{opacity:1,transform:'none'}])
  $('#sort').value=state.sort
  $('#sort-text').textContent=$('#sort').selectedOptions[0]?.textContent||'По умолчанию'
}
function changeResults(scroll=false){
  saveQuery()
  render()
  if(scroll){
    const top=$('.tools').getBoundingClientRect().top
    if(top>innerHeight*.46||top<0)window.scrollBy({top:top-24,behavior:motion.matches?'smooth':'instant'})
  }
}
function setupSearch(){
  const query=$('#query'), hints=$('#suggestions')
  if(!query.value)query.value=state.q
  let index=-1,choices=[],hintTimer
  function collapse(){
    hints.hidden=true;query.setAttribute('aria-expanded','false');query.removeAttribute('aria-activedescendant')
  }
  function open(){
    clearTimeout(hintTimer)
    if(!store)return
    index=-1
    choices=suggest(listings(),query.value.trim())
    hints.innerHTML=choices.map((c,k)=>`<div id="suggest-${k}" data-suggestion="${k}" role="option" aria-selected="false">${i('pin',18)}${e(c)}</div>`).join('')||
      '<p>Нет подсказок. Попробуйте «центр», «у моря» или «дом на 6 гостей».</p>'
    hints.hidden=false;query.setAttribute('aria-expanded','true')
  }
  function select(k){
    if(choices[k]){
      const chosen=choices[k]
      const exact=listings().find(h=>h.title===chosen)
      query.dataset.pick=exact?.id||''
      const count=(!exact&&guestIntent(chosen))||guestIntent(query.value)
      if(count)$('#guest-label').textContent=persons(count)
      query.dataset.count=count||''
      query.value=chosen
    }
    collapse()
  }
  query.addEventListener('input',()=>{
    delete query.dataset.pick
    delete query.dataset.count
    $('#guest-label').textContent=persons(guestIntent(query.value)??state.guests)
    open()
  })
  query.addEventListener('focus',open)
  query.addEventListener('click',open)
  query.addEventListener('blur',()=>{hintTimer=setTimeout(collapse,160)})
  query.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'){collapse();return}
    if(hints.hidden||!choices.length)return
    if(ev.key==='Enter'&&index>=0){ev.preventDefault();select(index);return}
    if(!['ArrowDown','ArrowUp'].includes(ev.key))return
    ev.preventDefault()
    index=(index+(ev.key==='ArrowDown'?1:index<0?0:-1)+choices.length)%choices.length
    Array.from(hints.children).forEach((el,k)=>el.setAttribute('aria-selected',String(index===k)))
    query.setAttribute('aria-activedescendant','suggest-'+index)
    hints.children[index].scrollIntoView({block:'nearest'})
  })
  hints.addEventListener('pointerdown',ev=>{if(ev.pointerType==='mouse')ev.preventDefault()})
  hints.addEventListener('click',ev=>select(ev.target.closest('[data-suggestion]')?.dataset.suggestion))
  $('#finder').onsubmit=async ev=>{
    ev.preventDefault();collapse();query.blur()
    if(!store)await ready
    if(!store)return toast('Подключитесь к серверу или откройте демо.')
    const q=query.value.trim()
    state.pick=query.dataset.pick??(q===state.q?state.pick:'')
    state.q=q
    state.guests=Number(query.dataset.count)||(!state.pick&&guestIntent(q))||state.guests
    delete query.dataset.count
    delete query.dataset.pick
    if(place&&state.q){
      const dest=new URL('./',document.baseURI)
      saveQuery();dest.search=location.search;location.assign(dest);return
    }
    changeResults(true)
  }
  $('#sort').onchange=ev=>{state.sort=ev.target.value;if(store)changeResults()}
  return ()=>{if(document.activeElement===query)open()}
}
function filters(){
  modal('Фильтры',filterForm(state,listings()),'refine')
  repaintFilters=watchFilters($('#filters'),opts=>found({...state,...opts}).length)
}
function removeCondition({drop,value}){
  const pos=Array.from($('#applied').querySelectorAll('[data-drop]')).findIndex(b=>b.dataset.drop===drop&&b.dataset.value===value)
  if(drop==='feature')state.features=state.features.filter(item=>item!==value)
  else if(drop==='guests')updateGuests(2)
  else if(drop==='start')state.start=state.end=''
  else if(drop==='q')state.q=state.pick=''
  else if(['auto','min','max','type','rooms'].includes(drop))state[drop]=fromQuery(new URLSearchParams())[drop]
  restoreInput()
  changeResults()
  const focus=$('#applied').querySelectorAll('[data-drop]')
  ;(focus[Math.min(pos,focus.length-1)]||$('[data-action=filters]')).focus({preventScroll:true})
}
function restoreInput(){
  const query=$('#query')
  if(!query)return
  query.value=state.q
  delete query.dataset.pick
  delete query.dataset.count
  $('#suggestions').hidden=true
  query.setAttribute('aria-expanded','false')
  query.removeAttribute('aria-activedescendant')
}
let reserveObserver
function detailView(){
  const h=listings().find(x=>x.id===propertyId)
  current=h
  if(!h){reserveObserver?.disconnect();root.innerHTML=empty('Объявление снято','Выберите другое жильё в каталоге.',catalogLink);lastHome='';return}
  if(lastHome!==JSON.stringify(h)){
    lastHome=JSON.stringify(h)
    root.innerHTML=detail(h,state,saved().has(h.id))
    reserveObserver?.disconnect()
    const bar=$('.mobile-book')
    if('IntersectionObserver' in window){
      reserveObserver=new IntersectionObserver(([entry])=>{bar.hidden=entry.isIntersecting},{rootMargin:'0px 0px -40px'})
      reserveObserver.observe($('[data-action=reserve]'))
    }
    document.title=h.title+' | Бухта'
    const prev=preference('return')
    if(prev&&prev.startsWith(new URL('./',document.baseURI).href))$('[data-return]').href=prev
  }
  const fav=$('#content .fav')
  const liked=saved().has(h.id)
  fav.setAttribute('aria-pressed',String(liked))
  fav.querySelector('span').textContent=liked?'В избранном':'В избранное'
  const count=nights(state.start,state.end), ok=count&&store.available(h.id,state.start,state.end)
  const msg=state.guests>h.guests?'Максимум гостей — '+h.guests:count&&!ok?'Эти даты недоступны. Выберите другой период.':''
  $('#quote').innerHTML=msg?`<p class="error">${msg}</p>`:count?`<div class="row"><span>За ${duration(count)}</span><b>${money(count*h.price)}</b></div>`:''
  $('[data-action=reserve]').textContent=msg||!count?'Выбрать '+(state.guests>h.guests?'гостей':'даты'):'Забронировать'
  $('.mobile-book button').textContent=!msg&&count?'К бронированию':$('[data-action=reserve]').textContent
  $('.mobile-book strong').textContent=money(h.price*(count&&ok?count:1))
  $('.mobile-book small').textContent=count&&ok?'за '+duration(count):'за ночь'
}
const expiry=new Intl.DateTimeFormat('ru',{timeZone:'Asia/Magadan',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const status={pending:'На рассмотрении',confirmed:'Подтверждено',cancelled:'Отменено',rejected:'Отклонено',expired:'Время истекло',completed:'Завершено'}
function trip(b,h){
  const active=['pending','confirmed'].includes(b.status)
  const id=e(b.id),title=e(b.homeTitle||h?.title||b.homeId)
  return `<article class="trip" aria-labelledby="stay-${id}">
    ${h?`<a class="trip-photo" href="${e(url(h))}" aria-label="Открыть объявление «${e(h.title)}»"><img loading="lazy" src="${e(pic(h.photos[0],true))}" alt=""></a>`:''}
    <div class="trip-info">
      <div class="trip-label"><span class="status ${e(b.status)}">${status[b.status]}</span> <span>Бронь № ${e(b.id.slice(0,8))}</span></div>
      <h2 id="stay-${id}">${title}</h2>
      <p class="stay-meta">${persons(b.guests)} на ${duration(nights(b.start,b.end))}. Время Магадана</p>
      <div class="journey"><div><small>Заезд с 14:00</small><time datetime="${e(b.start)}">${day(b.start,true)}</time></div>
      <span aria-hidden="true">${i('wave',20)}</span>
      <div><small>Выезд до 12:00</small><time datetime="${e(b.end)}">${day(b.end,true)}</time></div></div>
      ${b.status==='pending'?`<p class="deadline">Ждём ответ до ${expiry.format(new Date(b.expiresAt))}. Тестовая оплата подтвердит бронь сразу.</p>`:''}
    </div>
    <div class="trip-actions">
      <div class="trip-sum"><strong>${money(b.total)}</strong>${b.paid?'<span>Оплачено</span>':active?'<small>Без оплаты</small>':''}</div>
      ${active?`<div class="choices">${!b.paid?`<button class="secondary" data-pay="${id}">Оплатить</button>`:''}
        ${b.status==='confirmed'?`<button class="outline" data-ics="${id}" title="Скачать событие .ics">${i('calendar',18)}В календарь</button>`:''}
        <button class="cancel-trip" data-cancel="${id}">Отменить бронь</button></div>`:''}
    </div>
  </article>`
}
function trips(user){
  const list=user&&!user.admin?store.list():[]
  const all=list.length?listings():[]
  const key=JSON.stringify([user,list,all])
  if(lastTrips===key)return
  lastTrips=key
  if(!user){root.innerHTML='<h1>Мои брони</h1>'+empty('Войдите, чтобы увидеть поездки','Здесь можно проверить статус, оплатить заявку или отменить бронь.',loginBtn);return}
  if(user.admin){root.innerHTML=empty('Брони гостей','Все заявки собраны в панели управления.',manageLink);return}
  const active=[],past=[]
  for(const b of list)(['pending','confirmed'].includes(b.status)?active:past).push(b)
  active.sort((a,b)=>a.start.localeCompare(b.start))
  const show=bookings=>bookings.map(b=>trip(b,all.find(x=>x.id===b.homeId))).join('')
  root.innerHTML='<h1>Мои брони</h1>'+(list.length?show(active)+(past.length?'<h2 class="trip-history">История</h2>'+show(past):''):
    empty('Здесь появятся ваши поездки','Выберите жильё и укажите даты заезда и выезда.',catalogLink))
}
async function admin(user){
  if(!user?.admin){
    adminUpdate=null
    root.innerHTML='<h1>Управление</h1>'+empty('Вход для администратора',server?'Войдите под учётной записью администратора этого сервера.': 'В деморежиме доступны только данные этого браузера. Для работы с общей базой подключите сервер на своём ПК.',server?loginBtn:'<button class="primary" data-action="demo-admin">Открыть демо админки</button> <button class="inline-btn" data-action="mode">Подключить сервер</button>')
    return
  }
  if(adminUpdate)return adminUpdate()
  const {mountAdmin}=await import('./admin.mjs')
  if(!store.user()?.admin)return
  adminUpdate=mountAdmin(root,store)
}
function render(){
  const user=store.user()
  $('#profile').textContent=user?.admin?'Админ':user?.login||'Войти'
  $('.account').setAttribute('aria-label',user?'Профиль, '+$('#profile').textContent:'Войти')
  $('#mode').textContent=server?'Сервер на ПК':'Подключить сервер'
  const count=saved().size
  $('#fav-count').hidden=!count;$('#fav-count').textContent=count
  if(page==='catalog')results()
  if(page!=='admin')carryStay(document)
  if(page==='detail')detailView()
  if(page==='bron')trips(user)
  if(page==='izbrannoe'){
    const set=saved(), list=listings().filter(h=>set.has(h.id))
    if(JSON.stringify(list)===lastSaved)return
    lastSaved=JSON.stringify(list)
    root.innerHTML='<h1>Избранное</h1><div class="grid">'+(list.map(h=>card(h,true,state)).join('')||
      empty('Сохраните понравившееся жильё','Нажмите на сердечко на фото, чтобы вернуться к объявлению позже.',catalogLink))+'</div>'
  }
  if(page==='admin')admin(user).catch(fail)
  if($('#date-label'))$('#date-label').textContent=dates(state.start,state.end)
  if($('#guest-label')){
    const query=$('#query')
    const draft=Number(query?.dataset.count)||(query&&!query.dataset.pick&&guestIntent(query.value))
    $('#guest-label').textContent=persons(draft||state.guests)
  }
}

function auth(register=false){
  modal(register?'Регистрация':'Вход в Бухту',`<p class="hint">${server?'Сервер на этом ПК. Для теста используйте вымышленные данные.':'Демоверсия. Придумайте тестовый логин и отдельный пароль. Профиль останется в этом браузере.'}</p>
    <form id="auth" autocomplete="off" data-type="${register?'register':'login'}">
    <label>Логин<input name="login" autocomplete="off" autocapitalize="off" spellcheck="false" minlength="3" maxlength="24" placeholder="От 3 символов" required></label>
    <div class="secret"><label>Пароль<input name="password" type="password" autocomplete="${server&&!register?'current-password':'new-password'}" minlength="8" maxlength="100" placeholder="От 8 символов" required></label>
      <button type="button" data-action="reveal" aria-label="Показать пароль" aria-pressed="false">${i('eye')}</button></div>
    <button type="submit" class="primary full">${register?'Зарегистрироваться':'Войти'}</button></form>
    <button class="switch" data-action="${register?'signin':'signup'}">${register?'У меня уже есть аккаунт':'Создать аккаунт'}</button>
    ${server?'':'<button class="switch" data-action="mode">Подключить сервер на ПК</button>'}`)
}
function account(){
  continued=null
  const u=store.user()
  if(!u||page==='admin'&&!u.admin)return auth()
  modal(u.admin?'Администратор':u.login,`<p class="hint">${server?'Сервер на этом ПК':'Данные этого браузера'}</p>
    ${u.mustChangePassword?'<p>Замените временный пароль в настройках.</p>':''}
    ${u.admin?manageLink:'<a class="poplink" href="bron/">Мои брони</a><a class="poplink" href="izbrannoe/">Избранное</a>'}
    ${server?'<button class="poplink" data-action="password">Изменить пароль</button>':'<a class="poplink" href="admin/">Демо админки</a>'}
    <button class="poplink" data-action="mode">${server?'Сервер на ПК':'Подключить сервер'}</button>
    <button class="outline full" data-action="logout">Выйти из аккаунта</button>`)
}
function mode(){
  modal(server?'Сервер на ПК':'Синхронизация с ПК',server?`<p>Брони и объявления хранятся в общей базе на этом компьютере. Статус обновляется каждые 10 секунд.</p>
    ${onPC?'<a class="outline" href="https://orewn.github.io/magadan-arenda/">Открыть на GitHub Pages</a>':'<button class="outline full" data-action="disconnect">Вернуться к демо в браузере</button>'}`:
    `<p>Сайт подключится к серверу Бухты на этом компьютере. Если браузер спросит, разрешите доступ к локальной сети.</p>
    <p class="hint">База сервера и демо в браузере хранятся отдельно. Для входа на сервер нужен отдельный профиль.</p>
    <button class="primary full" data-action="connect">Подключить сервер на ПК</button><a class="inline-btn" href="http://127.0.0.1:4387/">Открыть локальный сайт</a>`)
}
function menu(){
  modal('Меню',`<a href="./" class="poplink">${i('home')}Жильё</a><a href="bron/" class="poplink">${i('bag')}Мои брони</a>
    <a href="izbrannoe/" class="poplink">${i('heart')}Избранное</a><button class="poplink" data-action="collections">Подборки</button>
    <button class="poplink" data-action="help">Помощь</button><a href="admin/" class="poplink">Админка</a>
    <button class="poplink" data-action="mode">${server?'Сервер на ПК':'Подключить сервер'}</button>`)
}
function help(){
  modal('Как забронировать жильё',`<p>В поле «Куда» введите район, улицу или пожелание, например «студия в центре до 4 тысяч». Выберите даты и количество гостей.</p>
    <p>Откройте объявление, проверьте стоимость и нажмите «Забронировать». Войдите или создайте тестовый аккаунт.</p>
    <p>Варианты с молнией подтверждаются сразу. Для остальных выберите тестовую оплату или отправьте заявку администратору. Заявка действует 15 минут.</p>
    <p class="hint">Это демонстрационный сайт. Все предложения вымышлены. Не вводите настоящий пароль. Деньги не списываются.</p>
    <a class="poplink" href="admin/">Управление объявлениями</a>
    <button class="poplink" data-action="mode">${server?'Сервер на ПК':'Подключить сервер на ПК'}</button>`)
}
function datePicker(){
  modal('Даты поездки','<div class="calendar"></div>','cal')
  repaintCalendar=calendar(popup,state,(a,b)=>!propertyId||store.available(propertyId,a,b),(a,b)=>{
    state.start=a;state.end=b;close();changeResults()
  },()=>current?.price)
}
function guests(count=Number($('#query')?.dataset.count)||guestIntent($('#query')?.value)||state.guests){
  guestCount=count
  const limit=current?.guests||20
  modal('Гости',`<div class="row"><span>Всего гостей</span><div class="inline">
    <button class="circle" data-action="fewer" aria-label="Уменьшить" ${count<=1?'disabled':''}>${i('minus')}</button>
    <b aria-live="polite">${count}</b><button class="circle" data-action="more" aria-label="Увеличить" ${count>=limit?'disabled':''}>${i('plus')}</button>
    </div></div><p class="hint">Учитывайте всех гостей, в том числе детей. Максимум — ${limit}.</p>
    <button class="primary full" data-action="set-guests" ${count>limit?'disabled':''}>Готово</button>`)
}
function reserve(){
  if(!current)return
  if(state.guests>current.guests)return guests()
  if(!state.start||!store.available(current.id,state.start,state.end))return datePicker()
  if(!store.user()){continued=reserve;auth();return}
  if(store.user().admin){modal('Бронирование для гостей','<p>Выйдите из профиля администратора и войдите как гость.</p><button data-action="logout" class="outline full">Выйти</button>');return}
  const n=nights(state.start,state.end)
  checkout={h:current,start:state.start,end:state.end,guests:state.guests,total:n*current.price}
  modal('Проверьте бронь',`<p class="sub">${e(current.title)}</p>
    <p>${dates(state.start,state.end)}, ${persons(state.guests)}</p>
    <div class="row"><span>${money(current.price)} × ${duration(n)}</span><span>${money(checkout.total)}</span></div>
    <div class="row sum">Итого <span>${money(checkout.total)}</span></div>
    <p>${current.auto?'Бронирование подтвердится сразу, даже без оплаты.':'Оплата подтвердит бронь сразу. Без оплаты администратор сможет принять заявку в течение 15 минут.'}</p>
    <button class="primary full" data-action="checkout">${i('card')}Тестовая оплата</button>
    <button class="outline full" data-action="request">${current.auto?'Забронировать без оплаты':'Отправить заявку'}</button>
    <p class="hint">Демоверсия. Деньги не списываются.</p>`)
}
function pay(declined=false){
  modal(declined?'Оплата не прошла':'Тестовая оплата',`<p class="sub">${e(checkout.homeTitle||checkout.h?.title)}</p>
    <p>${dates(checkout.start,checkout.end)}, ${persons(checkout.guests)}</p>
    <div class="sum row">К оплате <span>${money(checkout.total)}</span></div>
    <p>${declined?'Тестовый платёж отклонён. Можно повторить попытку.':'Это имитация платежа. Реквизиты не нужны, со счёта ничего не спишется.'}</p>
    <button class="primary full" data-action="pay">Оплатить ${money(checkout.total)}</button>
    ${declined?'':'<button class="outline full" data-action="fail">Проверить отказ оплаты</button>'}`)
}
async function finish(paid){
  if(!checkout)return
  const {h,id,start,end,guests}=checkout
  const booking=id?await store.change(id,'pay'):await store.book(h,{start,end,guests,paid})
  checkout=null;render()
  const pending=booking.status==='pending'
  modal(paid?'Оплата прошла':pending?'Заявка отправлена':'Бронь подтверждена',
   `<p>${pending?'Даты зарезервированы на 15 минут. Статус можно проверить в разделе «Мои брони».':paid?'Бронь подтверждена автоматически. Реального списания не было.':'Вариант с мгновенным подтверждением. Оплатить можно в разделе «Мои брони».'}</p>
    <p class="sub">${e(booking.homeTitle||h?.title)}</p><p class="hint">Бронь № ${e(booking.id.slice(0,8))}</p>
    <p>${dates(start,end)}, ${money(booking.total)}</p><a data-focus class="primary full" href="bron/">Мои брони</a>`)
}
function slides(el,number){
  const h=listings().find(x=>x.id===el.dataset.gallery)
  if(!h)return
  const next=(number+h.photos.length)%h.photos.length
  const old=Number(el.dataset.index)
  if(old===next)return
  el.dataset.index=next
  const photo=el.querySelector('.photo')
  const before=photo.cloneNode(false)
  const fromRight=number>old
  if(motion.matches&&photo.complete){
    el.querySelector('.fading')?.remove()
    before.classList.add('fading');before.alt='';before.setAttribute('aria-hidden','true')
    before.removeAttribute('loading')
    el.insertBefore(before,photo.nextSibling)
    const go=async()=>{
      try{await photo.decode()}catch{}
      if(!before.isConnected)return
      const anim=glide(before,[{opacity:1,transform:'none'},{opacity:0,transform:'translateX('+(fromRight?-5:5)+'%)'}],230)
      if(anim)await anim.finished.catch(()=>{})
      before.remove()
    }
    queueMicrotask(go)
  }
  photo.src=pic(h.photos[next],!el.classList.contains('large'));photo.alt=h.title+', фото '+(next+1)
  el.querySelectorAll('.dots b').forEach((dot,k)=>dot.classList.toggle('on',k===next))
  const position=el.querySelector('.photo-position')
  if(position)position.textContent=(next+1)+' / '+h.photos.length
  if(el.classList.contains('large')&&!el.closest('.viewer'))document.querySelectorAll('[data-photo]').forEach((t,k)=>t.setAttribute('aria-pressed',String(k===next)))
}
function toggleFavorite(button){
  const id=button.dataset.fav,set=saved()
  const chosen=!set.has(id)
  if(chosen)set.add(id);else set.delete(id)
  if(!preference(savedKey(),[...set],true))return toast('Чтобы сохранять жильё, разрешите хранение данных в браузере.')
  button.setAttribute('aria-pressed',String(chosen))
  glide(button.querySelector('.ic'),[{transform:'scale(1)'},{transform:'scale(.72)',offset:.26},{transform:'scale(1.2)',offset:.58},{transform:'scale(1)'}],285)
  const label=chosen?'Убрать из избранного':'В избранное'
  button.setAttribute('aria-label',label+' — '+listings().find(x=>x.id===id)?.title)
  if(button.querySelector('span'))button.querySelector('span').textContent=chosen?'В избранном':'В избранное'
  $('#fav-count').hidden=!set.size;$('#fav-count').textContent=set.size
  if(page==='izbrannoe')render()
  toast(chosen?'Добавлено в избранное':'Удалено из избранного')
}
async function logout(){
  await store.logout();close();adminUpdate=null;lastTrips='';render()
}
const actions={
  account,help,mode,menu,close,filters,reserve,logout,
  reveal:()=>{
    const input=$('#auth [name=password]'),btn=$('#auth [data-action=reveal]')
    const visible=input.type==='password'
    input.type=visible?'text':'password'
    btn.setAttribute('aria-pressed',String(visible))
    btn.innerHTML=i(visible?'conceal':'eye')
  },
  mobile:()=>{ if(!state.start||state.guests>current.guests||!store.available(current.id,state.start,state.end))reserve()
    else $('.reserve').scrollIntoView({behavior:motion.matches?'smooth':'instant',block:'center'}) },
  collections:()=>modal('Подборки жилья','<div class="linklist">'+Object.entries(places).filter(([key])=>key).map(([key,[name]])=>`<a href="${key}/">${collectionArt(key)}${name}</a>`).join('')+'</div>'),
  signin:()=>auth(),signup:()=>auth(true),
  password:()=>modal('Изменить пароль','<form id="password"><label>Текущий пароль<input type="password" name="old" autocomplete="current-password" required></label><label>Новый пароль<input type="password" minlength="8" maxlength="100" name="next" autocomplete="new-password" required></label><button class="primary full" type="submit">Сохранить пароль</button></form>'),
  'demo-admin':async()=>{await store.demoAdmin();render()},
  connect:async()=>{
    const {createRemote}=await import('./remote.mjs')
    await createRemote()
    if(!preference('connected',true))throw Error('Для подключения разрешите хранение данных браузера.')
    location.reload()
  },
  disconnect:async()=>{try{await store?.logout()}finally{preference('connected',false);location.reload()}},
  reset:()=>{Object.assign(state,fromQuery(new URLSearchParams()));restoreInput();changeResults();$('[data-action=filters]').focus({preventScroll:true})},
  'reset-filters':()=>{
    const form=$('#filters')
    for(const el of form.elements){
      if(el.type==='radio')el.checked=el.value===''||el.value==='0'
      if(el.type==='checkbox')el.checked=false
      if(el.type==='number')el.value=''
    }
    repaintFilters()
    form.querySelector('.filter-body').scrollTop=0
  },
  fewer:()=>guests(guestCount-1),more:()=>guests(guestCount+1),
  'set-guests':()=>{
    const q=$('#query')
    if(q){
      delete q.dataset.count
      if(!q.dataset.pick&&guestIntent(q.value)&&guestIntent(q.value)!==guestCount)q.value=withoutGuestIntent(q.value)
    }
    updateGuests(guestCount);close();changeResults()
  },
  checkout:()=>pay(),fail:()=>pay(true),pay:()=>finish(true),request:()=>finish(false),
  cancel:async()=>{await store.change(checkout.id,'cancel');checkout=null;close();render();toast('Бронь отменена. Даты снова доступны.')},
  reload:()=>location.reload()
}

async function busy(btn,fn){
  if(btn.disabled)return
  try{
    const pending=fn()
    if(pending?.then){btn.disabled=true;try{await pending}finally{btn.disabled=false}}
  }catch(err){fail(err);await sync()}
}
let waitingClick
document.addEventListener('click',async event=>{
  if(event.target===popup){
    const b=popup.getBoundingClientRect()
    if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)close()
  }
  if(event.target.closest('.listing h3 a'))preference('return',location.href)
  if(event.target.matches('.destination,.destination svg,.destination path'))$('#query').focus()
  const btn=event.target.closest('button')
  if(!btn||btn.disabled)return
  const d=btn.dataset
  if(!store&&!['close','mode','disconnect','reload'].includes(d.action)){
    if(waitingClick)return
    waitingClick=btn
    btn.setAttribute('aria-busy','true')
    await ready
    btn.removeAttribute('aria-busy')
    waitingClick=null
    if(!store)return toast('Подключитесь к серверу или откройте демо.')
    if(page==='detail'&&!current&&!btn.isConnected)return
  }
  if(d.action&&Object.hasOwn(actions,d.action)){
    return busy(btn,actions[d.action])
  }
  if(!store)return
  if(d.drop)removeCondition(d)
  else if(d.fav)toggleFavorite(btn)
  else if(d.slide){const el=btn.closest('.gallery');slides(el,+el.dataset.index+Number(d.slide))}
  else if(d.photo!==undefined)slides($('.large'),Number(d.photo))
  else if(d.zoom!==undefined)modal(current.title,gallery(current,true,+$('.large').dataset.index),'viewer')
  else if(d.dates!==undefined)datePicker()
  else if(d.guests!==undefined)guests()
  else if(d.ics)return busy(btn,async()=>{
    const {downloadStay}=await import('./trip.mjs')
    const booking=store.list().find(b=>b.id===d.ics)
    downloadStay(booking,listings().find(h=>h.id===booking?.homeId))
  })
  else if(d.pay||d.cancel){
    checkout=store.list().find(x=>x.id===(d.pay||d.cancel))
    if(!checkout)return
    if(d.pay)pay()
    else modal('Отменить бронь?',`<p>${e(checkout.homeTitle)}. Даты ${dates(checkout.start,checkout.end)} снова станут доступны другим гостям.</p>
      <button class="primary full" data-action="cancel">Отменить бронь</button><button class="outline full" data-action="close">Оставить</button>`)
  }
})
popup.addEventListener('submit',event=>{
  event.preventDefault()
  const form=event.target, data=new FormData(form),get=k=>data.get(k)
  busy(event.submitter||form.querySelector('[type=submit]'),async()=>{
    if(form.id==='auth'){
      const favs=saved()
      await store[form.dataset.type](get('login').trim(),get('password'))
      if(favs.size)preference(savedKey(),[...new Set([...favs,...saved()])],true)
      close();render()
      if(continued){const resume=continued;continued=null;resume()}
    }else if(form.id==='filters'){
      if(get('max')&&Number(get('min'))>Number(get('max')))throw Error('Верхняя граница цены должна быть не ниже нижней.')
      Object.assign(state,readFilters(data))
      close();changeResults()
    }else if(form.id==='password'){
      await store.changePassword(get('old'),get('next'));close();render();toast('Пароль изменён')
    }
  })
})
let touch
document.addEventListener('touchstart',ev=>{
  const el=ev.target.closest('.listing,.large')
  touch=el&&{el:el.querySelector('.gallery')||el,x:ev.touches[0].clientX,y:ev.touches[0].clientY}
},{passive:true})
document.addEventListener('touchend',ev=>{
  if(!touch)return
  const {el,x,y}=touch,dx=ev.changedTouches[0].clientX-x
  if(Math.abs(dx)>54&&Math.abs(dx)>Math.abs(ev.changedTouches[0].clientY-y)*1.5)slides(el,+el.dataset.index+(dx<0?1:-1))
  touch=null
},{passive:true})
document.addEventListener('keydown',ev=>{
  if(!['ArrowLeft','ArrowRight'].includes(ev.key)||ev.altKey||ev.ctrlKey||ev.metaKey)return
  const el=popup.open?popup.querySelector('.viewer .gallery'):ev.target.closest('.gallery')||
    (ev.target.closest('.thumbs')?$('.photos-info .gallery'):null)
  if(!el)return
  ev.preventDefault()
  slides(el,Number(el.dataset.index)+(ev.key==='ArrowLeft'?-1:1))
  if(ev.target.closest('.thumbs'))document.querySelector('[data-photo="'+el.dataset.index+'"]')?.focus()
})
popup.addEventListener('close',()=>{
  if(popup.open)return
  const enlarged=popup.querySelector('.viewer .gallery')
  const original=$('.photos-info .gallery')
  if(enlarged&&original)slides(original,Number(enlarged.dataset.index))
  popup.replaceChildren()
  repaintCalendar=repaintFilters=null
})
document.addEventListener('error',ev=>{
  const img=ev.target
  if(img.matches?.('img.photo,.thumbs img,.trip img')&&!img.src.endsWith('/assets/bay-small.webp')){
    img.src='assets/bay-small.webp';img.alt='Фото жилья недоступно'
  }
},true)
window.addEventListener('popstate',()=>{
  if(!store||!['catalog','detail'].includes(page))return
  if(popup.open)close()
  Object.assign(state,fromQuery(new URLSearchParams(location.search)))
  restoreInput()
  render()
})
function offline(message){
  const bar=$('#connection');bar.hidden=false
  bar.innerHTML=`${e(message)} <button data-action="reload" class="link">Повторить</button>${onPC?'':' · <button class="link" data-action="disconnect">Демо в браузере</button>'}`
}
async function sync(){
  if(!store||updating||document.hidden)return
  updating=true
  try{
    const changed=await store.refresh()
    $('#connection').hidden=true
    const date=today()
    if(date!==dayShown){
      dayShown=date
      if(state.start&&state.start<date){
        state.start=state.end=''
        saveQuery()
        toast('Прошедшие даты сняты. Выберите новый период.')
      }
    }else if(changed===false&&!popup.open&&page!=='admin'&&page!=='catalog')return
    const key=JSON.stringify(store.user())
    if(accountKey!==key){accountKey=key;lastTrips='';lastResults=''}
    render()
    if(popup.open&&checkout?.h&&popup.querySelector('[data-action="checkout"],[data-action="pay"]')){
      const quoted=checkout
      if(!current||current.price!==quoted.h.price||current.guests<quoted.guests||current.auto!==quoted.h.auto||
        !store.available(quoted.h.id,quoted.start,quoted.end)){
        checkout=null
        modal('Условия изменились',`<p>${!current?'Объявление снято.':current.price!==quoted.h.price?
          'Новая цена за ночь — '+money(current.price)+'. Проверьте итоговую сумму перед бронированием.':
          'Проверьте условия и доступность выбранных дат ещё раз.'}</p><button class="primary full" data-action="close">Вернуться к выбору</button>`)
      }
    }
    if(popup.open)repaintFilters?.()
    if(popup.open&&repaintCalendar){
      const focused=document.activeElement.dataset.day
      repaintCalendar(focused?'[data-day="'+focused+'"]':null,true)
    }
  }catch(err){offline(err.message)}finally{updating=false}
}
async function init(){
  try{
    const restoreSearch=page==='catalog'?setupSearch():null
    if(server){
      const {createRemote}=await import('./remote.mjs')
      store=await createRemote(onPC?location.origin:undefined)
    }else store=createStore({homes})
    accountKey=JSON.stringify(store.user())
    render()
    restoreSearch?.()
    window.addEventListener('storage',sync)
    window.addEventListener('pageshow',e=>{if(e.persisted)sync()})
    document.addEventListener('visibilitychange',sync)
    setInterval(sync,10000)
  }catch(err){offline(err.message)}
}
const ready=init()
