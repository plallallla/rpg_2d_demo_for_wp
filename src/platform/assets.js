async function json(url){
  const r=await fetch(url)
  if(!r.ok)throw Error(url+' '+r.status)
  return r.json()
}
export async function loadAssets(){
  const [config,manifest]=await Promise.all([json('data/demo-v1.json'),json('assets/manifest.json')])
  const images={},errors=[]
  const ids=[config.room.background,config.blade.image,config.knight.image,...config.presentation.hero,...config.presentation.effects]
  await Promise.all([...new Set(ids)].map(async id=>{
    const im=new Image(),entry=manifest.images[id]
    if(!entry){errors.push(id+'：清单缺少条目');return}
    try{
      im.src=new URL(entry.src,document.baseURI).href
      await im.decode()
      images[id]=im
    }catch(e){errors.push(id);console.warn(id,e)}
  }))
  return {config,manifest,images,errors}
}
