// Small line drawings for the three empty states. No external icon pack or animation library.
export const coastline=(mode='search')=>`<svg class="coast" aria-hidden="true" viewBox="0 0 220 110">
  <path fill="#e5f1ff" d="M14 85Q32 25 72 38C109 50 124 -10 174 25Q200 41 209 85Z"/>
  <circle cx="152" cy="39" r="19" fill="#ff8857"/>
  <path d="M9 83 58 41 86 59 112 30 164 71 181 54 214 83Z" fill="#bfdafd"/>
  <path d="m32 64 26-23 20 13-18-3-7 6-2-5ZM88 57l24-27 33 26-28-9-3 3-7-6Z" fill="#fff"/>
  <path d="M5 84q10-6 28-4 23-9 42-9 42 7 71 6 38-9 69 7Z" fill="#7faef2"/>
  <g fill="none" stroke="#125abd" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.7">
    <path d="M12 85h196M27 91h20m8 0h119m8 0h12M65 98h34m7 0h44"/>
    <path d="M38 28q7 0 11 5 4-5 10-5M73 15q6 1 9 5 4-5 10-5"/>
    ${mode==='saved'?'<path fill="#ff815d" stroke="#c34826" d="M110 53C92 34 69 62 110 81 151 62 128 34 110 53Z"/>':
    mode==='bron'?'<path fill="#fff" d="M79 71h68l-10 13H91Zm34-47V66H84Zm6 9v33h20Z"/>':
    '<circle cx="105" cy="55" r="21" fill="#fff" fill-opacity=".7"/><path stroke-width="6" d="m121 70 17 16"/><path d="M93 54q2-9 11-11"/>'}
  </g></svg>`

export const spray=`<svg class="glints" viewBox="0 0 1440 350" preserveAspectRatio="none" aria-hidden="true">
  <g fill="#fffde1"><path d="m903 240 1-6 1 6 10 1-10 1-1 6-1-6-10-1Z"/><path d="m985 214 1-5 1 5 7 1-7 1-1 5-1-5-7-1Z"/><path d="m811 273 1-4 1 4 9 1-9 1-1 4-1-4-9-1Z"/><path d="m947 261 1-6 1 6 8 1-8 1-1 6-1-6-8-1Z"/></g>
</svg>`

export const collectionArt=key=>{
 const scene={
   centr:'M4 29V11h12v18m0-13h10v13M8 15h4m-4 5h4m8 0h2m-12 9v-4m16-13 5-4 5 4v17',
   nagaeva:'m13 24 2-14h7l2 14M14 11V7l5-4 5 4v4Zm2 6h6M4 19l4-3m21-5 6 3',
   sokol:'m4 17 13-4 8-8 5 1-5 8 10 4-1 3-13-1-5 6-4-1 2-6-10 1Z',
   oblast:'m2 26 12-17 7 8 6-9 12 18m-30-9 5-2 4 2m2 0 4 5',
   doma:'M4 27 17 6l13 21Zm10-1v-7h6v7M32 9l6 12h-8m4 1v5',
   komandirovka:'M6 24V8h27v16m-30 0h34l-3 4H6Z',
   's-detmi':'M3 22q1-9 9-9t9 9v3M8 8a4 4 0 1 1 8 0 4 4 0 1 1-8 0ZM23 24q1-6 6-6t6 6M26 14a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z',
   studii:'M4 26V13h6V6h21v7h5v13Zm6-13v7h21v-7M9 26v3m22-3v3',
   'u-morya':'M3 20q4-4 8 0t8 0 8 0 9 0M10 14a8 8 0 1 1 16 0',
   nedorogo:'M11 27V5h10a7 7 0 1 1 0 14H7m0 4h16'
 }[key]
 return `<svg class="scene" aria-hidden="true" viewBox="0 0 40 34" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle stroke="none" fill="#ff9267" cx="30" cy="9" r="6"/><path d="${scene}"/>${['nagaeva','u-morya'].includes(key)?'<path d="M3 26q4-3 8 0t8 0 8 0 9 0"/>':''}</svg>`
}
