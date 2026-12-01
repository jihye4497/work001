import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonicalIngredientName} from '../js/ingredient-aliases.js';
import {validateData} from '../js/ingredients.js';
const read=async p=>JSON.parse(await readFile(new URL('../'+p,import.meta.url),'utf8'));
const write=(p,v)=>writeFile(new URL('../'+p,import.meta.url),JSON.stringify(v,null,2)+'\n');
const compact=s=>(s||'').normalize('NFKC').replace(/\s/g,'');
const source=await read('data/source/chuchu-source-review.json');
const ingredients=await read('data/ingredients.json');
const recipes=await read('data/recipes.json');
const catalog=await read('data/recipe-categories.json');
const policy=await read('data/source/chuchu-import-policy.json');
const lookup=new Map();
for(const i of ingredients)for(const name of [i.name,...i.aliases])if(!lookup.has(compact(name)))lookup.set(compact(name),i);
for(const i of ingredients)lookup.set(compact(i.name),i);
const priorIngredientIds=new Set(ingredients.map(i=>i.id));
for(const i of policy.newIngredients||[]){const old=lookup.get(compact(i.name));if(old){assert.deepEqual(old,i);continue;}ingredients.push(i);lookup.set(compact(i.name),i);}
const fraction=s=>s.includes('/')?s.split('/').map(Number).reduce((a,b)=>a/b):Number(s);
const missing=new Map(),held=[],built=[];
for(const entry of source.entries){
 const id=entry.videoId, rule=policy.entries[id];
 if(!rule){held.push({videoId:id,title:entry.title,reason:'재료 행·인분·분류 검토 전'});continue;}
 if(rule.hold){held.push({videoId:id,title:entry.title,reason:rule.hold});continue;}
 const text=entry.creatorComments?.map(c=>c.text).find(t=>t.includes(rule.anchor||'레시피'))||entry.description||'';
 const selected=entry.creatorComments?.map(c=>c.text).find(t=>t.includes(rule.anchor||'레시피'))||text;
 const lines=selected.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const start=lines.findIndex(l=>l.includes(rule.anchor||'레시피')&&/^[ㅡ\-]/.test(l));
 if(start<0){held.push({videoId:id,title:entry.title,reason:'제작자 재료표 시작점을 확인하지 못함'});continue;}
 const rows=[],reviewRows=[],errors=[];
 for(const line of lines.slice(start+1)){
  if(/^(?:계량|영상에서|영상속|영상 봐|저는 간이|총 소금)/.test(line))break;
  if(/^[ㅡ\-,]+$/.test(line))continue;
  const override=rule.lines?.[line];
  if(override?.omit){reviewRows.push({sourceText:line,omitted:true,reason:override.omit});continue;}
  if(/^[ㅡ\-]/.test(line)){reviewRows.push({sourceText:line,heading:true});continue;}
  if(Array.isArray(override)){
   for(const part of override){const ingredient=lookup.get(compact(canonicalIngredientName(part.name)))||lookup.get(compact(part.name));if(!ingredient){errors.push(line);if(!missing.has(part.name))missing.set(part.name,[]);missing.get(part.name).push({videoId:id,line});continue;}rows.push({ingredientId:ingredient.id,amount:part.amount??null,unit:part.unit??null,note:`원문: ${line} · ${part.name} 수량은 원문 기준 · 제작자 계량 1스푼=10ml, 1컵=180ml`});reviewRows.push({sourceText:line,ingredientId:ingredient.id,amount:part.amount??null,unit:part.unit??null});}
   continue;
  }
  let name,amount=null,unit=null;
  if(override){({name,amount=null,unit=null}=override);}
  else{
   const normalized=line.replace(/한스푼\s*반/g,'1.5스푼').replace(/(\d+(?:\.\d+)?)\s*스푼\s*반/g,(_,n)=>`${+n+0.5}스푼`).replace(/반\s*(스푼|컵|개|모|단)/g,'0.5$1').replace(/한\s*(줌|주먹|개|대|쪽|스푼)/g,'1$1');
   const first=normalized.search(/\d/);
   const quantity=normalized.match(/\d+(?:\.\d+)?(?:\/\d+)?\s*(?:kg|g|ml|mL|L|리터|스푼|컵|큰술|작은술|마리|개|알|장|봉지|봉|팩|단|줄|모|대|꼬집|통|줌|주먹|톨|토막|근|뿌리|조각|쪽)/);
   const rawName=(first>=0?normalized.slice(0,first):normalized.replace(/\s*(?:약간|적당량|조금|톡.*|토핑용 따로|약)$/,'')).trim().replace(/\s*(?:약간|조금|작은 거|작은거|작은 것|작은것|큰 것|큰것|큰 거|큰거|중간것|주먹크기|크게|넉넉히|이정도|가득|수북하게|요정도)$/,'').trim();
   name=policy.names[compact(rawName)]||rawName;
   if(quantity){const q=quantity[0].match(/^([\d./]+)\s*(.*)$/);amount=fraction(q[1]);unit=q[2];}
   const mass=[...line.matchAll(/(\d+(?:\.\d+)?)\s*(kg|g|ml|mL)(?![a-zA-Z])/g)].at(-1);
   if(mass){amount=Number(mass[1]);unit=mass[2];}
   if(/\d\s*(?:~|or)\s*\d/.test(line)&&!mass){amount=null;unit=null;}
  }
  for(let pass=0;pass<5;pass++){const mapped=policy.names[compact(name)];if(!mapped||mapped===name)break;name=mapped;}
  const canonical=canonicalIngredientName(name),ingredient=lookup.get(compact(canonical))||lookup.get(compact(name));
  if(!ingredient){if(!missing.has(name))missing.set(name,[]);missing.get(name).push({videoId:id,line});errors.push(line);continue;}
  if(amount!==null&&!Number.isFinite(amount)){errors.push(line);continue;}
  const note=`원문: ${line} · 제작자 계량 1스푼=10ml, 1컵=180ml${override?.reason?' · '+override.reason:''}`;
  rows.push({ingredientId:ingredient.id,amount,unit,note});reviewRows.push({sourceText:line,ingredientId:ingredient.id,amount,unit});
 }
 for(const addition of rule.additionalIngredients||[]){const ingredient=lookup.get(compact(addition.name));assert.ok(ingredient,addition.name);rows.push({ingredientId:ingredient.id,amount:addition.amount,unit:addition.unit,note:addition.reason});reviewRows.push({addedByUser:true,...addition,ingredientId:ingredient.id});}
 if(errors.length||!rows.length){held.push({videoId:id,title:entry.title,reason:'재료 행 확인 필요',lines:errors});continue;}
 const recipe={id:`chuchu-${id}`,name:rule.name,baseServings:rule.servings||1,servingsStatus:rule.explicit?'explicit':'estimated',servingsEvidence:rule.evidence||'2026-12-01 사용자 승인: 반찬·무침·샐러드·김치·청은 원문 전체 1회 제조량.',...(rule.batch?{calculationMode:'batch'}:{}),...(rule.range?{servingsRange:{min:rule.range[0],max:rule.range[1]}}:{}),cookMinutes:null,cookingType:rule.category,imagePath:null,sourceName:'추추의 한끼식사',sourceUrl:entry.url,sourceTitle:entry.title,sourceNote:'2026-12-01 공개 제작자 댓글 재료표 대조. 원문 단위·수량 미기재 보존. 사진·조리 문장 미사용.',ingredients:rows};
 built.push({recipe,review:{videoId:id,name:rule.name,sourceUrl:entry.url,commentIds:entry.creatorComments.map(c=>c.commentId),ingredientHash:createHash('sha256').update(selected).digest('hex'),rows:reviewRows}});
}
await write('data/source/chuchu-import-report.json',{checkedOn:'2026-12-01',sourceMethod:'공개 제작자 댓글·설명란의 재료표 확인. 영상 장면 직접 검수와 구분.',sourceCount:source.entries.length,sourceFetchFailures:source.entries.filter(e=>e.fetchError).length,selectedCount:Object.values(policy.entries).filter(e=>!e.hold).length,ready:built.length,held,missingNames:[...missing].map(([name,uses])=>({name,uses})),entries:built.map(b=>b.review)});
if(process.argv.includes('--write')){
 for(const {recipe}of built){const index=recipes.findIndex(r=>r.id===recipe.id);if(index>=0){assert.equal(recipes[index].sourceUrl,recipe.sourceUrl);recipes[index]=recipe;}else recipes.push(recipe);const category=policy.entries[recipe.id.slice(7)].category;const c={recipeId:recipe.id,name:recipe.name,categories:[category],mealRole:category==='반찬'?'반찬':category==='국·찌개'?'국·찌개':'주메뉴',classificationNote:'2026-12-01 제작자 메뉴명·재료표 기준 검토'};const old=catalog.entries.findIndex(c=>c.recipeId===recipe.id);if(old>=0)catalog.entries[old]=c;else catalog.entries.push(c);}
 const used=new Set(recipes.flatMap(r=>r.ingredients.map(i=>i.ingredientId)));
 for(let n=ingredients.length-1;n>=0;n--)if(!priorIngredientIds.has(ingredients[n].id)&&!used.has(ingredients[n].id))ingredients.splice(n,1);
 validateData(ingredients,recipes);
 await write('data/ingredients.json',ingredients);await write('data/recipes.json',recipes);await write('data/recipe-categories.json',catalog);
}
console.log(JSON.stringify({ready:built.length,held:held.length,missing:[...missing.keys()]}));
