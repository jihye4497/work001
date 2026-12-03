import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {browseCategory,ingredientBrowseGroup,BROWSE_SUBCATEGORIES,browseIngredients,seasonalIngredients,koreaMonth} from '../js/ingredient-browse.js';
const ingredients=JSON.parse(await readFile(new URL('../data/ingredients.json',import.meta.url),'utf8'));
test('라면 분말/후레이크 스프는 별도재료를 유지하며 양념 조미로 이동',async()=>{
 const {ingredientDisplayName}=await import('../js/ingredient-display-names.js');
 const {searchIngredients}=await import('../js/ingredients.js');
 const before=JSON.stringify(ingredients);
 const names=['라면스프','라면 분말스프','라면 후레이크 스프'];
 for(const name of names){
  const item=ingredients.find(i=>i.name===name);
  assert.deepEqual(ingredientBrowseGroup(item),{category:'양념',subcategory:'조미'});
  assert.ok(browseIngredients(ingredients,'양념','조미').some(i=>i.id===item.id));
  assert.ok(!browseIngredients(ingredients,'기타','면·떡').some(i=>i.id===item.id));
 }
 const flakes=ingredients.find(i=>i.name==='라면 후레이크 스프');
 assert.equal(ingredientDisplayName(flakes),'라면 건더기스프');
 assert.ok(searchIngredients(ingredients,'라면 건더기스프').some(i=>i.id===flakes.id));
 assert.equal(new Set(names.map(name=>ingredients.find(i=>i.name===name).id)).size,3);
 assert.equal(JSON.stringify(ingredients),before);
});
test('화면 분류는 농산·육수산·기타·양념으로 구분하고 원본을 바꾸지 않음',()=>{
 const before=JSON.stringify(ingredients);
 for(const [name,category] of [['쌀','농산물'],['현미','농산물'],['사과','농산물'],['팽이버섯','농산물'],['미역','육·수산'],['다시마','육·수산'],['두부','기타'],['계란','육·수산'],['소금','양념']]) {
  const item=ingredients.find(i=>i.name===name);assert.ok(item);assert.equal(browseCategory(item),category);
  assert.ok(browseIngredients(ingredients,category).some(i=>i.id===item.id));
 }
 assert.equal(JSON.stringify(ingredients),before);
});
test('제철은 열두 달의 등록 재료와 출처를 제공하고 원본 재료를 보존',()=>{
 const before=JSON.stringify(ingredients),signatures=new Set();
 for(let month=1;month<=12;month++){
  const result=seasonalIngredients(ingredients,month);
  assert.equal(result.month,month);
  assert.ok(result.items.length>0,`${month}월 제철 재료`);
  assert.ok(result.items.some(item=>browseCategory(item)==='농산물'),`${month}월 농산물`);
  assert.ok(result.items.some(item=>browseCategory(item)==='육·수산'),`${month}월 수산물`);
  assert.equal(new Set(result.items.map(item=>item.id)).size,result.items.length,`${month}월 중복 재료`);
  assert.ok(result.items.every(item=>ingredients.includes(item)),`${month}월 실존 재료`);
  assert.ok(result.sources.length>0,`${month}월 출처`);
  for(const source of result.sources){
   assert.equal(new URL(source.url).protocol,'https:');
   assert.ok(typeof source.name==='string'&&source.name.trim(),`${month}월 출처명`);
  }
  assert.equal(new Set(result.sources.map(source=>source.url)).size,result.sources.length,`${month}월 중복 출처`);
  signatures.add(result.items.map(item=>item.id).sort().join(','));
 }
 assert.ok(signatures.size>1,'월에 따라 제철 목록이 달라야 함');
 assert.equal(JSON.stringify(ingredients),before);
});

test('제철 월은 한국 월경계를 따르고 잘못된 월 입력을 거부',()=>{
 for(const [instant,month] of [['2026-10-31T14:59:59Z',10],['2026-10-31T15:00:00Z',11],['2026-12-31T14:59:59Z',12],['2026-12-31T15:00:00Z',1],['2026-02-28T15:00:00Z',3]])assert.equal(koreaMonth(new Date(instant)),month);
 assert.equal(seasonalIngredients(ingredients).month,koreaMonth());
 for(const value of [0,13,-1,1.5,'2',NaN,Infinity,null])assert.throws(()=>seasonalIngredients(ingredients,value),String(value));
});


test('합의한 세부 분류와 전체 우선순위가 원본 수량·분류 변경 없이 적용',()=>{
 const pairs=[['계란','알류'],['메추리알','알류'],['날치알','알류'],['두부','가공식품'],['유부','가공식품'],['우유','유제품'],['스파게티','면·떡'],['밀가루','가루류'],['식용유','기름'],['소금','조미'],['맛술','조미'],['간장','장류'],['후추가루','향신'],['팽이버섯','버섯'],['쌀','곡물·콩']];
 for(const [name,sub] of pairs){const i=ingredients.find(i=>i.name===name);assert.ok(i,name);assert.equal(ingredientBrowseGroup(i).subcategory,sub,name);}
 for(const i of ingredients){const group=ingredientBrowseGroup(i);assert.ok(BROWSE_SUBCATEGORIES[group.category].includes(group.subcategory)||['가공식품','향신'].includes(group.subcategory),i.name);}
 assert.equal(browseIngredients(ingredients,'농산물')[0].name,'양파');
 assert.equal(browseIngredients(ingredients,'육·수산')[0].name,'계란');
 assert.equal(browseIngredients(ingredients,'기타')[0].name,'두부');
 assert.equal(browseIngredients(ingredients,'양념')[0].name,'소금');
 assert.ok(browseIngredients(ingredients,'농산물','과일').every(i=>ingredientBrowseGroup(i).subcategory==='과일'));
});


test('소금 용도 표기는 선택 목록에서 숨기고 실제 다른 소금 제품은 유지',()=>{
 const rows=browseIngredients(ingredients,'양념');
 for(const name of ['소금(데치는용)','소금(쓴맛 제거용)','소금물'])assert.equal(rows.some(i=>i.name===name),false);
 for(const name of ['소금','저염소금','천일염','맛소금'])assert.ok(rows.some(i=>i.name===name),name);
 assert.deepEqual(BROWSE_SUBCATEGORIES['양념'],['장류','소스','기름','조미','고추·후추','허브·시즈닝','기타 향신']);
});
