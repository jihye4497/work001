import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateData} from '../js/ingredients.js';
import {applyRecipeCategories} from '../js/recipe-filters.js';
import {aggregate} from '../js/shopping-list.js';
import {ingredientBrowseGroup} from '../js/ingredient-browse.js';
const read=async p=>JSON.parse(await readFile(new URL('../'+p,import.meta.url),'utf8'));
const ingredients=await read('data/ingredients.json'),recipes=await read('data/recipes.json');
const byName=new Map(ingredients.map(i=>[i.name,i]));
const recipe=id=>recipes.find(r=>r.id==='chuchu-'+id);
const rows=(id,name)=>recipe(id).ingredients.filter(i=>i.ingredientId===byName.get(name)?.id);

test('추추 쇼츠 추가분은 출처·분류·원문 단위·원문 미기재를 보존한다',async()=>{
 const catalog=await read('data/recipe-categories.json'),report=await read('data/source/chuchu-import-report.json');
 const added=recipes.filter(r=>r.id.startsWith('chuchu-'));
 assert.equal(added.length,report.ready);
 assert.equal(report.sourceCount,308);
 assert.equal(report.ready+report.held.length,report.sourceCount);
 assert.deepEqual(report.missingNames,[]);
 assert.equal(new Set(added.map(r=>r.name.replace(/\s/g,''))).size,added.length);
 validateData(ingredients,applyRecipeCategories(recipes,catalog));
 for(const r of added){assert.equal(r.sourceName,'추추의 한끼식사');assert.match(r.sourceUrl,/^https:\/\/www.youtube.com\/shorts\/[\w-]{11}$/);assert.equal(r.imagePath,null);assert.ok(r.ingredients.length>0);for(const i of r.ingredients)if(i.unit==='스푼')assert.match(i.note,/10ml/);}
 for(const e of report.held)assert.ok(!recipe(e.videoId));
});

test('동태탕 부재료를 빠짐없이 포함하고 알·이리와 대파를 중복 확대하지 않는다',()=>{
 const id='s2o9jk_YJMM';
 assert.equal(recipe(id).baseServings,4);
 assert.equal(recipe(id).servingsStatus,'estimated');
 assert.equal(rows(id,'동태 알·이리')[0].amount,200);
 assert.deepEqual(rows(id,'대파').map(i=>i.amount),[100,100]);
 for(const name of ['쑥갓','팽이버섯','홍고추'])assert.equal(rows(id,name)[0].amount,null);
});

test('손질 전후 재투입·제조한 육수는 다시 구매하지 않는다',()=>{
 assert.deepEqual(rows('lTrS6SXoEdI','청매실').map(i=>[i.amount,i.unit]),[[5,'kg']]);
 assert.deepEqual(rows('PMzl-mDdAJY','돼지 껍데기').map(i=>[i.amount,i.unit]),[[600,'g']]);
 assert.equal(recipe('Coj4Qm9VsqQ').ingredients.filter(i=>/닭육수|닭 육수/.test(i.note)).length,0);
 assert.equal(rows('s_qBJfzEbFU','통조림 참치').length,1);
});

test('반찬 제조량은 식사 인원과 독립이고 사용자 확인 범위·빠진 밥을 반영한다',()=>{
 const r=recipe('s_qBJfzEbFU'),selected=[{recipeId:r.id,times:1}];
 assert.equal(r.calculationMode,'batch');
 const totals=people=>aggregate(ingredients,recipes,selected,people).map(row=>[row.ingredient.id,[...row.totals],row.unknown]);
 assert.deepEqual(totals(1),totals(4));
 assert.equal(rows('ASjsAtryeeM','청양고추')[0].amount,4);
 assert.equal(rows('6lUwqBnUD6A','국간장')[0].amount,1);
 assert.match(rows('ASjsAtryeeM','청양고추')[0].note,/1~4개/);
 for(const id of ['H2IS5kBP9F4','DUl0M2g0Gnw'])assert.equal(rows(id,'밥')[0].amount,null);
 assert.equal(rows('DUl0M2g0Gnw','계란')[0].amount,3);
});

test('한 줄에 두 수량·두 재료가 있으면 모두 계산하고 새 재료도 알맞게 분류한다',()=>{
 assert.deepEqual(rows('n5xdDLff-MQ','부침가루').map(i=>[i.amount,i.unit]),[[1,'컵'],[1,'스푼']]);
 assert.equal(rows('htJEcQMZGvk','국멸치')[0].amount,1);
 for(const name of ['백태','호랑이콩','기장','차조'])assert.deepEqual(ingredientBrowseGroup(byName.get(name)),{category:'농산물',subcategory:'곡물·콩'});
 for(const name of ['청매실','연시'])assert.equal(ingredientBrowseGroup(byName.get(name)).subcategory,'과일');
 assert.equal(ingredientBrowseGroup(byName.get('동태 알·이리')).subcategory,'생선');
});

test('후속 확인된 매실청·후추·디포리와 제조 육수 재사용을 반영한다',()=>{
 assert.equal(rows('EINEZO4TAFU','매실청')[0].amount,70);
 assert.match(rows('7_P3Vwsg7aI','후추가루')[0].note,/사용자 확인/);
 for(const id of ['s6_d93iesrY','HdDjzFMcx0A','459JFr4FdPE','5hC0dT3-Jhc']){
  assert.equal(rows(id,'디포리')[0].amount,10);
  assert.match(rows(id,'디포리')[0].note,/멸치 대체 가능/);
  assert.ok(!recipe(id).ingredients.some(i=>/^원문: 육수 /.test(i.note)));
 }
});
