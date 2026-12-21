import {family,resolveBuild} from '../sim/build.mjs'

export function mountGear(c,get,apply,redraw){
  const b=c.build
  const dialog=document.querySelector('#gear')
  const opener=document.querySelector('#equip')
  const fields=dialog.querySelector('#slots')
  const surface=dialog.querySelector('select')
  const controls={}
  let draft
  const entries=Object.entries
  for(const [k,[name]] of entries(b.surfaces))surface.add(new Option(name,k))
  function refresh(){
    const gear={}
    for(const [slot,select] of entries(controls)){
      if(select.value)gear[slot]=select.value
      const item=b.items[select.value]
      select.nextElementSibling.textContent=item?
        entries(item[3]).map(([key,n])=>b.stats[key]+(n>0?'+':'')+n+(key==='capacity'?' kg':'%')).join(' · '):'—'
    }
    draft=resolveBuild(c,gear,surface.value)
    const d=draft
    dialog.querySelector('output').textContent=[
      '负重 '+d.weight.toFixed(1)+' / '+d.capacity+' kg'+(d.weight>d.capacity?' · 超载':''),
      '抓地 ×'+d.grip.toFixed(2),'惯性 ×'+d.inertia.toFixed(2),
      '极速 '+Math.round(d.speed)+' px/s','制动 '+Math.round(d.brake)+' px/s²'
    ].join('　')
  }
  function fill(gear){
    for(const [slot,select] of entries(controls))select.value=gear[slot]||''
    refresh()
  }
  for(const [slot,title] of entries(b.slots)){
    const label=document.createElement('label')
    const select=document.createElement('select')
    select.add(new Option('未装备',''))
    for(const [id,[type,name,kg]] of entries(b.items)){
      if(family(slot)===type)select.add(new Option(name+' · '+kg+' kg',id))
    }
    controls[slot]=select
    label.append(title,select,document.createElement('small'))
    fields.append(label)
  }
  for(const [title,gear] of entries(b.presets)){
    const button=document.createElement('button')
    button.textContent=title
    button.onclick=()=>fill(gear)
    dialog.querySelector('nav').append(button)
  }
  dialog.onchange=refresh
  dialog.querySelector('#save').onclick=()=>{
    apply(draft)
    dialog.close()
  }
  dialog.querySelector('#cancel').onclick=()=>dialog.close()
  dialog.onclose=()=>{opener.blur();redraw()}
  opener.disabled=false
  opener.onclick=()=>{
    const current=get()
    surface.value=current.surface
    fill(current.gear)
    dialog.showModal()
  }
  return dialog
}
