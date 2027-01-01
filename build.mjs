import {readdirSync,readFileSync,statSync,writeFileSync,createReadStream} from "node:fs"
import {createGunzip,gzipSync} from "node:zlib"
import {Readable} from "node:stream"
import {fileURLToPath} from "node:url"
process.chdir(fileURLToPath(new URL(".",import.meta.url)))
const folders={runtime:"runtimes",asset:"assets",skill:"skills",capability:"capabilities",character:"characters",skin:"skins",outfit:"outfits",accessory:"accessories",collection:"collections",scene:"scenes",world:"worlds",story:"stories"}
const version=/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/
const id=/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/
const filename=/^[a-zA-Z0-9_][a-zA-Z0-9._-]*$/u
const items=[],known=new Map()
const json=path=>JSON.parse(readFileSync(path,"utf8"))
async function header(paths){
 const chunks=async function*(){ for(const file of paths)yield* createReadStream(file) }
 const input=Readable.from(chunks()),stream=input.pipe(createGunzip())
 let data=Buffer.alloc(0)
 try{
 for await(const b of stream){
 data=Buffer.concat([data,b])
 if(data.length<4)continue
 const length=data.readUInt32BE(0)
 if(length>8*1024*1024)throw Error("包头过大")
 if(data.length>=length+4)return JSON.parse(data.subarray(4,4+length)).addon
 }
 throw Error("包头不完整")
 }finally{input.destroy();stream.destroy()}
}
for(const [type,dir] of Object.entries(folders)){
 for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,"en"))){
 if(!entry.isDirectory()||entry.name.startsWith("."))continue
 const folder=dir+"/"+entry.name+"/"
 const check=(ok,field)=>{if(!ok)throw Error(folder+" 检查失败 "+field)}
 const m=json(folder+"manifest.json")
 check(Array.isArray(m.worlds)&&m.worlds.length&&m.worlds.every(v=>["2d","3d"].includes(v))&&new Set(m.worlds).size===m.worlds.length&&(!["asset","character","skin","scene"].includes(type)||m.worlds.length===1),"worlds")
 check(filename.test(entry.name),"目录名")
 if(type==="skill"||type==="asset")check(/^[a-z][a-z0-9-]*$/.test(entry.name)&&m.path===entry.name+".addon.json","技能使用英文短名，文件名与目录名保持一致")
 check(typeof m.id==="string"&&m.id.length<=96&&id.test(m.id)&&!known.has(m.id),"id")
 check(m.type===type&&version.test(m.version),"type / version")
 for(const [key,max] of [["name",80],["author",80],["description",300]])check(typeof m[key]==="string"&&m[key].trim()&&m[key].length<=max,key)
 if(m.tags)check(Array.isArray(m.tags)&&m.tags.length<=16&&m.tags.every(t=>typeof t==="string"&&t.trim()&&t.length<=40),"tags")
 if(m.menu!==undefined){
   check(type==="skill"&&Array.isArray(m.menu)&&m.menu.length<=8,"menu")
   const labels=new Set()
   const valid=(s,n)=>typeof s==="string"&&s.trim()&&s.length<=n&&!/[\r\n\0]/.test(s)
   for(const row of m.menu){
     check(["character","interaction","scene","audio"].includes(row?.category)&&valid(row.label,24)&&valid(row.request,160)&&(row.input===undefined||valid(row.input,50)),"菜单入口")
     const key=row.category+":"+row.label.trim()
     check(!labels.has(key),"菜单按钮重名")
     labels.add(key)
   }
 }
 if(m.id.startsWith("soulstage."))check(m.author==="soul stage" && m.id.startsWith("soulstage."+type+"."),"官方包命名")
 if(type==="story"){
  check(m.path===entry.name+".story.soulstage" && m.requires?.[m.worldId] && m.story?.premise?.trim() && Number.isInteger(m.story.days) && m.story.days>0 && m.story.days<=365 && m.story.beats?.length>0 && m.story.beats.length<=64,"故事清单")
  const {premise,outline,days,chapterDays=1,calendar,roles,setting,channel,receivers=[]}=m.story
  let chapters=Math.ceil(days/chapterDays)
  if(calendar!==undefined){
   const time=Date.parse("2001-"+calendar?.start)
   check(Number.isFinite(time)&&new Date(time).toISOString().slice(5,10)===calendar.start&&Number.isInteger(calendar.weekday)&&calendar.weekday>=1&&calendar.weekday<=7&&m.story.chapterDays===undefined,"故事日历")
   const last=new Date(time+(days-1)*86400000)
   chapters=(last.getUTCFullYear()-2001)*12+last.getUTCMonth()-new Date(time).getUTCMonth()+1
   check(Array.isArray(calendar.breaks??[])&&(calendar.breaks??[]).length<=24&&(calendar.breaks??[]).every(b=>Number.isInteger(b.from)&&Number.isInteger(b.through)&&b.from>=1&&b.from<=b.through&&b.through<=days&&b.name?.trim()&&b.name.length<=32),"假期")
  }
  check((setting===undefined||setting.trim()&&setting.length<=1200)&&(channel===undefined||channel.trim()&&channel.length<=24)&&(roles===undefined||Object.entries(roles).every(([family,role])=>known.get(family)?.type==="character"&&role?.trim()&&role.length<=160)),"公开背景、身份与频道")
  check(Number.isInteger(chapterDays)&&chapterDays>=1&&chapterDays<=days&&(m.story.chapterDays===undefined||Array.isArray(outline)),"每章天数")
  check(premise.length<=2000&&(outline===undefined||Array.isArray(outline)&&outline.length===chapters&&outline.every(v=>typeof v==="string"&&v.trim()&&v.length<=1400)),"背景与分章大纲")
  const seen=new Set()
  for(const b of m.story.beats){
   check((b.group===undefined||/^[a-z][a-z0-9_-]{0,47}$/.test(b.group))&&(b.received===undefined||receivers.some(r=>r.id===b.received)),"互斥分支与交付条件")
   check(!seen.has(b.id)&&(b.after===undefined||[b.after].flat().every(id=>seen.has(id)))&&(b.through===undefined||Number.isInteger(b.through)&&b.through>=b.day&&b.through<=days)&&m.requires[b.room]&&(b.brief===undefined?b.fact?.trim()&&b.fact.length<=160:b.title?.trim()&&b.title.length<=48&&b.brief.trim()&&b.brief.length<=240&&!b.timed&&!b.npc&&b.fact===undefined&&!!outline)&&(["world","local"].includes(b.scope)||b.scope==="cast"&&channel&&Object.keys(roles??{}).length)&&b.day>0&&b.day<=m.story.days&&b.start>=0&&b.end<=1440&&b.start<b.end,"故事事件")
   if(b.asset) check(b.effect==="fireworks"&&m.requires[b.asset]&&known.get(b.asset)?.type==="asset","故事特效依赖")
   seen.add(b.id)
  }
 }
 if(type==="world"){
  check(m.path===entry.name+".world.soulstage" && m.world?.setting?.trim() && m.requires?.[m.world.home] && m.requires?.[m.world.town],"世界清单")
  check(["visitor","strict","native"].includes(m.world.entry??"visitor"),"准入模式")
  if(m.world.entry==="strict")check(Array.isArray(m.world.allowedCharacters)&&m.world.allowedCharacters.length>0,"允许入住的角色包")
  if(m.world.entry==="native")check(m.world.origin?.hometown?.trim()&&m.world.origin?.occupation?.trim(),"原生身份的故乡和职业")
 }
 if(type==="world"||type==="story"){
  const receivers=m[type].receivers??[],ids=new Set(),beats=new Set(m.story?.beats?.map(b=>b.id))
  check(Array.isArray(receivers)&&receivers.length<=24,"交付点数量")
  for(const r of receivers){
   check(typeof r.id==="string"&&/^[a-z][a-z0-9_-]{0,47}$/.test(r.id)&&!ids.has(r.id)&&r.name?.trim()&&r.name.length<=48&&m.requires[r.room]&&r.room!==m.worldId&&Array.isArray(r.accepts)&&r.accepts.length>0&&r.accepts.length<=24&&r.accepts.every(n=>n?.trim()&&n.length<=32)&&[r.open,r.close].every(k=>k===undefined||beats.has(k))&&(r.ready===undefined||typeof r.ready==="boolean"),"交付点")
   ids.add(r.id)
  }
 }
 if(type==="world"||type==="story"){
  const frame=v=>{const b=Buffer.from(JSON.stringify(v)),n=Buffer.alloc(4);n.writeUInt32BE(b.length);return Buffer.concat([n,b])}
  const content=gzipSync(Buffer.concat([frame({format:"SoulStage/"+type+"/1",addon:m}),frame({end:0})]))
  if(!process.argv.includes("--check"))writeFileSync(folder+m.path,content)
 }

 const paths=[m.path].flat()
 check(paths.length>0&&paths.length<=64&&new Set(paths).size===paths.length,"path")
 let size=0
 const files=paths.map(name=>{
 check(typeof name==="string"&&filename.test(name),"文件名")
 const path=folder+name,stat=statSync(path)
 check(stat.isFile()&&stat.size&&stat.size<=50*1024*1024,"分片大小")
 size+=stat.size
 return path
 })
 const code=type==="skill"||type==="asset"||type==="capability"
 if(code)check(files.length===1 && typeof m.path==="string" && m.path.endsWith(type==="capability"?".capability.json":".addon.json")&&size<=(type==="capability"?2097152:65536),"代码包")
 const body=code||type==="runtime"?json(files[0]):await header(files)
 check(JSON.stringify(body.worlds)===JSON.stringify(m.worlds),"worlds 与包不一致")
 check(["id","version","name"].every(k=>body?.[k]===m[k]),"清单与包信息不一致")
 if(code)check(m.minPlatform===body.minPlatform&&(m.minPlatform===undefined||version.test(m.minPlatform)),"最低平台版本")
 if(["skill","capability","runtime"].includes(type))check(JSON.stringify(body.requires??{})===JSON.stringify(m.requires??{}),"依赖与包不一致")
 if(type==="runtime"){
  check(m.id==="soulstage.runtime."+entry.name&&m.path===entry.name+".runtime.json"&&body.format==="SoulStage/runtime/1"&&body.type===type,"运行环境")
  for(const platform of ["win32-x64","darwin-arm64","darwin-x64"]){
   const f=body.targets[platform]??body.targets.any
   check(f&&f.url.startsWith("https://")&&/^[a-f0-9]{64}$/.test(f.sha256)&&f.size>0&&["file","gzip","archive"].includes(f.format)&&f.entry.split("/").every(s=>/^[a-zA-Z0-9_][\w.+-]*$/.test(s)),platform)
  }
 }else if(type==="asset"){
 if(body.layout==="npc")check(m.worlds[0]==="3d"&&body.theme?.parts?.length&&body.theme.joints?.length&&body.theme.speed>0&&body.theme.actions?.length&&body.theme.variants?.length,"NPC 素材")
 check(body.format==="SoulStage/addon/1"&&body.entry==="asset"&&body.theme&&!body.body&&!Object.keys(body.requires??{}).length,"素材格式")
 }else if(type==="skill"){
 check(body.entry!=="asset","素材请放入 assets")
 if(body.entry==="live_adapter")check(body.scope==="world"&&body.adapter?.protocol==="bilibili-open-live-v2"&&["chat","gift","sc","delete"].every(k=>Object.values(body.adapter.commands).includes(k))&&!body.body&&!body.steps,"直播适配包")
 if(body.entry==="camera"){
  const point=v=>Array.isArray(v)&&v.length===4&&v.every(Number.isFinite)&&v[0]>=3&&v[0]<=16&&Math.abs(v[1])<=0.55&&v[2]>=0.08&&v[2]<=0.56&&Math.abs(v[3])<=0.4
  check(body.scope==="world"&&m.worlds.length===1&&m.worlds[0]==="3d"&&!body.body&&!body.steps&&!body.menu&&!Object.keys(body.requires??{}).length,"三维运镜")
  check(Number.isFinite(body.lead)&&body.lead>=0&&body.lead<=1&&Number.isFinite(body.pairRange)&&body.pairRange>=1&&body.pairRange<=5,"运镜范围")
  for(const key of ["idle","walk","speech","pair","action","rest"]){
   const shot=body.shots?.[key]
   check(point(shot?.from)&&point(shot?.to)&&Number.isFinite(shot.seconds)&&shot.seconds>=3&&shot.seconds<=90,"运镜轨迹 "+key)
  }
 }
 if(body.entry==="publication"){
  check(body.writer===(body.scope==="world"?"management":"soul"),"刊物撰稿模型")
  const sources=body.scope==="world"?["action","speech","environment","exchange"]:["action","exchange","speech","work","plan","contact"]
  check(["character","world"].includes(body.scope)&&!body.body&&!body.steps&&Array.isArray(body.sections)&&body.sections.length>0&&body.sections.every(v=>sources.includes(v))&&new Set(body.sections).size===body.sections.length&&/^#[0-9a-f]{6}$/i.test(body.accent)&&Number.isInteger(body.highlights)&&body.highlights>=3&&body.highlights<=10,"刊物范围、版面或配色")
 }
 if(body.entry==="display"){
  const asset=known.get(body.asset)
  check(asset?.type==="asset"&&body.requires?.[body.asset]&&json(asset.path).layout==="screen","平板素材依赖")
  check(Array.isArray(body.channels)&&body.channels.length&&body.channels.every(v=>["search","reading","video"].includes(v)),"平板活动类型")
 }
 if(body.entry==="activity")check(known.get(body.asset)?.type==="asset"&&body.requires?.[body.asset],"互动素材依赖")
 check(body.format==="SoulStage/addon/1" && (body.scope??"character")===(m.scope??"character"),"技能格式或作用域")
 }else if(type==="capability"){
 check(body.format==="SoulStage/checkpoint/1"&&body.extensions?.length===1&&m.kind===body.extensions[0].kind&&m.name===body.extensions[0].title,"基础能力")
 }else check(body.type===type,"资源类型")
 if(type==="scene")check(id.test(m.worldId)&&body.worldId===m.worldId,"场景所属世界")
 if(type==="world"||type==="story")check(JSON.stringify(m)===JSON.stringify(body),"世界或故事清单与包不一致")
 if(type==="skin")check(known.get(m.characterId)?.type==="character"&&body.characterId===m.characterId&&id.test(m.rigId)&&m.rigId===body.rigId&&m.renderer===body.renderer&&m.renderer==="three"&&m.worlds[0]==="3d","皮肤关联或渲染器")
 if(type==="character")check(m.id===m.characterId&&body.characterId===m.id&&m.worlds.every(w=>id.test(m.defaultSkins?.[w])),"角色标识或初始皮肤")
 if(["accessory","outfit","collection"].includes(type)){
  check(known.get(m.characterId)?.type==="character"&&body.characterId===m.characterId,"所属角色")
  if(type==="collection")check(Object.keys(m.requires??{}).length>0&&JSON.stringify(body.requires)===JSON.stringify(m.requires),"整合包依赖")
  else{
   const defaults=Object.values(known.get(m.characterId).defaultSkins??{})
   check(JSON.stringify(m.variants)===JSON.stringify(body.variants)&&Object.keys(m.variants).length>0,"服装适配")
   for(const [key,v] of Object.entries(m.variants))check((defaults.includes(key)&&v.renderer==="live2d")||(known.get(key)?.type==="skin"&&known.get(key).characterId===m.characterId&&known.get(key).rigId===v.rigId&&known.get(key).renderer===v.renderer),"皮肤或骨架")
  }
 }
 const item={...m,path:Array.isArray(m.path)?files:files[0],size}
 if(body.scene)item.scene=body.scene
 if(type==="story")delete item.story
 known.set(m.id,item);items.push(item)
 for(const key of ["usage","models","reads"])check(typeof m[key]==="string"&&m[key].trim()&&m[key].length<=600,key)
 const md=["# "+m.name,m.description,...Object.entries(m.requires??{}).filter(([id])=>id.startsWith("soulstage.runtime.")).map(([id,v])=>"运行依赖　"+id+" ≥ "+v),"适用维度　"+m.worlds.join(" / ").toUpperCase(),...(m.worldId?["所属世界　"+m.worldId]:[]),"## 如何使用",m.usage,"**模型配置**　"+m.models,"**读取的信息**　"+m.reads,"版本 "+m.version+" · "+m.author+" · `"+m.id+"`"].join("\n\n")+"\n"
 if(process.argv.includes("--check"))check(readFileSync(folder+"README.md","utf8")===md,"README.md")
 else writeFileSync(folder+"README.md",md)
 }
}
const done=new Set()
function visit(item,chain=[]){
 if(done.has(item.id))return
 if(chain.includes(item.id))throw Error("循环依赖 "+item.id)
 for(const [key,min] of Object.entries(item.requires??{})){
 const dep=known.get(key)
 if(!dep||(dep.type==="runtime"?!["skill","capability","runtime"].includes(item.type):["runtime","capability"].includes(item.type)?true:item.type==="scene"&&item.scene.kind==="town"?dep.type!=="asset"||json(dep.path).layout!=="npc":item.type==="story"?(key===item.worldId?dep.type!=="world":dep.type==="asset"?json(dep.path).layout!=="fireworks":dep.type!=="scene"||dep.worldId!==item.worldId||!dep.worlds.includes("3d")):item.type==="world"?(dep.type!=="scene"||dep.worldId!==item.id||!item.worlds.includes(dep.worlds[0])):item.type==="collection"?(!["character","outfit","skin","accessory"].includes(dep.type)||dep.characterId!==item.characterId):(!["skill","asset"].includes(dep.type)||!item.worlds.every(v=>dep.worlds.includes(v))))||!version.test(min)||dep.version.localeCompare(min,"en",{numeric:true})<0)throw Error("缺少依赖 "+key+" "+min)
 visit(dep,[...chain,item.id])
 }
 done.add(item.id)
}
for(const item of items){
 visit(item)
 if(item.type==="world"){
  const w=item.world,home=known.get(w.home),town=known.get(w.town)
  if(home?.worlds[0]!=="3d"||!home.scene?.indoor||town?.scene?.kind!=="town")throw Error("世界需要匹配的住宅和小镇")
  for(const id of Object.values(w.rooms??{}))if(!item.requires[id]||known.get(id)?.worlds[0]!=="2d")throw Error("缺少对应平面房间 "+id)
 }
 if(item.type==="scene"&&item.id.startsWith("soulstage.")&&known.get(item.worldId)?.type!=="world")throw Error("缺少场景所属世界 "+item.worldId)
}

const out=JSON.stringify({format:"SoulStage/catalog/1",version:"0.1.0",items:items.filter(m=>m.type!=="runtime"),runtimes:items.filter(m=>m.type==="runtime")},null,2)+"\n"
if(Buffer.byteLength(out)>1024*1024)throw Error("目录超过 1 MB")
if(process.argv.includes("--check")){
 if(readFileSync("catalog.json","utf8")!==out)throw Error("请执行 node build.mjs 更新目录")
}else writeFileSync("catalog.json",out)
console.log(items.length+" packages")
