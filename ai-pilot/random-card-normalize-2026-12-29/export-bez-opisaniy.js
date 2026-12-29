// Товары без описаний: данные карточки (форма export.js) с пропуском уже писанных.
const fs=require('fs'),path=require('path'),R='/workspace/construction-tools-api/',W=path.dirname(__dirname)+'/';
const {api,sleep,cardOf,isFree}=require(R+'.claude/skills/claude-edit-products/scripts/https/lib.js');
const ids=new Set();
(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=d+'/'+e.name;
 if(e.isDirectory())walk(p);else if(/(final|texts)\.json$|^(out|skipped|cards)-.*\.json$/.test(e.name)){try{const j=JSON.parse(fs.readFileSync(p,'utf8'));if(Array.isArray(j))for(const t of j)if(t&&t.id)ids.add(t.id)}catch{}}}})(R+'ai-pilot');
const junk=/наклейк|ветровик|брелок|рамка|бальзам|шампун|антенн|ароматиз|косметик|подсветк|номерн|коврик|чехол/i;
const L=JSON.parse(fs.readFileSync(W+'gaps.json','utf8').replace(/\nHTTP \d+\s*$/,'')).data.filter(p=>!ids.has(p.id)&&!junk.test(p.name));
console.log('к выгрузке',L.length);
(async()=>{const out=[],why={};let n=0;
 for(const p of L){n++;try{
  const pub=await api('GET','products/'+encodeURIComponent(p.slug));
  if(!pub||pub.redirectTo||pub.stockStatus!=='in_stock'){why.gone=(why.gone||0)+1;continue}
  const c=cardOf({...pub},pub);out.push(c);
 }catch(e){why.err=(why.err||0)+1}
 if(n%100===0){fs.writeFileSync(W+'pool.json',JSON.stringify(out));console.log(n,out.length,JSON.stringify(why))}
 await sleep(250)}
 fs.writeFileSync(W+'pool.json',JSON.stringify(out));console.log('done',out.length,JSON.stringify(why))})();
