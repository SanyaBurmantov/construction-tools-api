// Исправления данных: node fix.js [--apply]. Прежние значения — в before.json.
const fs=require('fs'); const {api,sleep}=require('../../.claude/skills/claude-edit-products/scripts/https/lib');
const F=JSON.parse(fs.readFileSync(__dirname+'/fixes.json')), apply=process.argv.includes('--apply');
(async()=>{const before=[];
 for(const f of F){ const p=await api('GET','products/'+f.slug); if(!p){console.log('НЕТ',f.slug);continue}
  const have=Object.fromEntries((p.productSpecs||[]).map(s=>[s.name,s.value]));
  before.push({id:p.id,slug:f.slug,name:p.name,categoryId:p.category.id,specs:Object.fromEntries(Object.keys(f.specs).map(k=>[k,have[k]??null])),descriptionShort:p.descriptionShort,descriptionFull:p.descriptionFull,seoTitle:p.seoTitle,seoDescription:p.seoDescription});
  if(!apply) continue;
  await api('POST',`admin/products/${p.id}/specifications`,{replace:true,specs:Object.entries(f.specs).map(([name,value])=>({name,value}))});
  const b={}; if(f.name) b.name=f.name; if(f.categoryId) b.categoryId=f.categoryId;
  if(Object.keys(b).length) await api('PATCH','admin/products/'+p.id,b);
  await sleep(300);
  const q=await api('GET','admin/products/'+p.id); console.log('ok',q.slug===f.slug?'':'СЛАГ ИЗМЕНИЛСЯ',q.name,'|',q.category?.name,'|',q.lockedFields.filter(x=>/spec:|name|categoryId/.test(x)).join(' ')); }
 if(!apply){fs.writeFileSync(__dirname+'/before.json',JSON.stringify(before,null,1)); before.forEach(b=>console.log(b.slug,JSON.stringify(b.specs),'\n   ',(b.descriptionFull||'—').slice(0,420).replace(/\n/g,' ')))}
})().catch(e=>{console.error(e.message);process.exit(1)});
