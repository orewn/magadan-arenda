export const normalize = s=>String(s).toLowerCase().replaceAll('ё','е').replace(/wi[- ]?fi|вай[- ]?фай/g,'wifi').replace(/[^а-яa-z0-9]+/g,' ').trim()
const parts = s=>normalize(s).split(' ').filter(Boolean)
function near(a,b) {
  if(a===b || b.startsWith(a))return true
  if(a.length<4||b.length<4||Math.abs(a.length-b.length)>1)return false
  if(a.length>b.length)[a,b]=[b,a]
  let i=0
  while(i<a.length&&a[i]===b[i])i++
  return a.length!==b.length ? a.slice(i)===b.slice(i+1) :
    a.slice(i+1)===b.slice(i+1) || (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
const filler = /^(?:в|и|со?|для|от|на|по|под|к|у|близ|около|рядом|руб|рублей|р|снять|нужн[аыо]?|аренд[ау]|жилье|ночь|посуточно|сутки|дней|дня|суток|есть|хочу|район|недалеко|возле|центр[уеа]?м?)$/
const stem=s=>s.replace(/(?:ской|ная|ную|ого|ами|ями|кой|ом|ий|ой|ая|ые|ую|ые|а|е|ы|у|и)$/,'')
const terms=[
  [/^центр/,h=>h.area==='Центр'],[/^магадан/,h=>h.city==='Магадан'],
  [/^студи/,h=>h.type==='Студия'],[/^(дом[аиу]?|коттедж.*|дач.*|загород.*)$/,h=>h.type==='Дом'],
  [/^квартир/,h=>h.type!=='Дом'], [/^(однуш|одноком)/,h=>h.rooms===1&&h.type!=='Дом'],
  [/^(двуш|двухком)/,h=>h.rooms===2&&h.type!=='Дом'],[/^(трё?шк|трехком)/,h=>h.rooms===3&&h.type!=='Дом'],
  [/^(аэропорт|рейс|вылет)/,h=>h.city==='Сокол'],
  [/^мор[еяю]/,h=>h.area.startsWith('Бухта')||h.features.includes('Вид на море')],
  [/^(питом|живот|собак|кошк|котом|псом)/,h=>h.features.includes('Можно с питомцами')],
  [/^(парков|стоян)/,h=>h.features.includes('Парковка')],
  [/^(семь|семей|дет|ребен)/,h=>h.features.includes('Детская кроватка')],
  [/^(командиров|работ|рабоч)/,h=>h.features.includes('Рабочее место')],
  [/^недорог|^дешев|^бюджет/,h=>h.price<=4000],
  [/^(мгнов|авто)/,h=>h.auto],
  [/^(саун|баня)/,h=>h.features.includes('Сауна')],
]
export function search(homes,query=''){
  let text=normalize(query.slice(0,140)).replace(/магадан(?:ская|ской)? (?:и )?област[ьи]/g,'')
  const checks=[]
  const extract=(re,fun)=>{text=text.replace(re,(_,a,b)=>{checks.push(fun(Number(a.replaceAll(" ","")),b));return ' '})}
  extract(/до (\d{1,3} \d{3}|\d+)\s*(тыс[а-я]*|к(?= |$))?/g,(n,u)=>h=>h.price<=n*(u?1000:1))
  extract(/(\d+) (гост[а-я]*|чел[а-я]*|мест[а-я]*)/g,n=>h=>h.guests>=n)
  extract(/(\d+) ?(комн[а-я]*|к(?= |$))/g,n=>h=>h.rooms===n&&h.type!=='Дом')
  if(/вид[а-я]* (?:на )?(?:мор[ея]|бухт[уы])/.test(text)){
    checks.push(h=>h.features.includes('Вид на море'))
    text=text.replace(/вид[а-я]* (?:на )?(?:мор[ея]|бухт[уы])/,'')
  }
  const words=[]
  for(const t of text.split(' ').filter(Boolean)){
    const check=terms.find(([re])=>re.test(t))
    if(check)checks.push(check[1])
    else if(!filler.test(t))words.push(t)
  }
  return homes.filter(h=>{
    if(!checks.every(check=>check(h)))return false
    if(!words.length)return true
    const tokens=parts([h.title,h.city,h.area,h.street,h.type,...h.features].join(' '))
    return words.every(t=>tokens.some(w=>near(t,w)||(t.length>=4&&stem(t)===stem(w))))
  })
}
export function suggest(homes,query=''){
  const q=normalize(query)
  const targets=[...new Set(['Магадан и область','Центр Магадана','Бухта Нагаева','Бухта Гертнера','Сокол','Студия до 4 тысяч','Дом на 6 гостей','С питомцами','С видом на море',...homes.flatMap(h=>[h.city,h.area,h.street,h.title])])]
  const nearHits=targets.filter(x=>normalize(x).includes(q)||parts(x).some(w=>near(q,w)))
  const named=q?search(homes,q).map(h=>h.title):[]
  return [...new Set([...nearHits,...named])].slice(0,6)
}
