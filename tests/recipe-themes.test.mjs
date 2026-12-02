import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {RECIPE_THEMES,applyRecipeThemes,normalizeRecipeTheme} from '../js/recipe-themes.js';
import {recommend,searchMenus,MODES} from '../js/recommendations.js';
import {createStore,defaultDraft,KEYS} from '../js/storage.js';
import {isOfferedRecipe} from '../js/catalog-exclusions.js';
const ingredients=[{id:'tofu',name:'두부',aliases:[],isSeasoning:false},{id:'onion',name:'양파',aliases:[],isSeasoning:false}];
const recipes=['a','b','c'].map((id,i)=>({id,name:['두부 요리','양파두부 요리','두부 특별 요리'][i],baseServings:1,foodCategories:['반찬'],ingredients:[{ingredientId:'tofu',amount:100,unit:'g',note:null},...(i===1?[{ingredientId:'onion',amount:50,unit:'g',note:null}]:[])]}));
const catalog={entries:[{recipeId:'a',name:'두부 요리',themes:['home','light']},{recipeId:'b',name:'양파두부 요리',themes:['delivery']},{recipeId:'c',name:'두부 특별 요리',themes:['special']}]};
const tagged=applyRecipeThemes(recipes,catalog);
const draft=mode=>({...defaultDraft(mode),selectedIngredientIds:['tofu'],activeInterestIds:['tofu']});

test('모든 공개 메뉴의 테마는 중복 지정하고 재료 조건·순위는 보존한다',()=>{
 for(const mode of MODES){
  const d=draft(mode),all=recommend(ingredients,tagged,d),before=JSON.stringify(d);
  assert.equal(all.length,3);
  assert.deepEqual(recommend(ingredients,tagged,{...d,selectedTheme:'all'}),all);
  for(const theme of RECIPE_THEMES){
   const selected={...d,selectedTheme:theme.id};
   assert.deepEqual(recommend(ingredients,tagged,selected),all.filter(x=>x.recipe.themes.includes(theme.id)));
  }
  assert.equal(JSON.stringify(d),before);
  assert.deepEqual(recommend(ingredients,tagged,{...d,selectedTheme:'light',selectedFoodCategories:['면요리']}),[]);
  assert.deepEqual(recommend(ingredients,tagged,{...d,selectedTheme:'light'},['a']),[]);
  assert.deepEqual(recommend(ingredients,tagged,{...d,selectedTheme:'light',selectedRecipes:[{recipeId:'a',times:1}]}),[]);
 }
 assert.deepEqual(recommend(ingredients,tagged,{...draft(MODES[1]),selectedIngredientIds:['tofu','onion'],activeInterestIds:['tofu','onion'],selectedTheme:'light'}),[]);
 assert.deepEqual(recommend(ingredients,tagged,{...defaultDraft(),selectedTheme:'light'},[],['tofu']).map(x=>x.recipe.id),['a']);
 assert.equal(searchMenus(tagged,'양파')[0].id,'b');
});

test('이전 저장값·알 수 없는 테마는 테마만 초기화하고 선택 메뉴를 보존',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 const original={...draft(MODES[0]),selectedRecipes:[{recipeId:'a',times:2,servings:3}],checkedIngredientIds:['tofu']};
 delete original.selectedTheme;
 memory.set(KEYS.draft,JSON.stringify(original));
 let store=createStore(storage);assert.equal(store.draft.selectedTheme,'');
 store.draft.selectedTheme='special';store.saveDraft();
 store=createStore(storage);assert.equal(store.draft.selectedTheme,'special');assert.deepEqual(store.draft.selectedRecipes,original.selectedRecipes);
 store.draft.selectedTheme='all';store.saveDraft();
 store=createStore(storage);assert.equal(store.draft.selectedTheme,'all');assert.deepEqual(store.draft.selectedRecipes,original.selectedRecipes);assert.deepEqual(store.draft.checkedIngredientIds,original.checkedIngredientIds);
 memory.set(KEYS.draft,JSON.stringify({...original,selectedTheme:{invalid:true}}));
 store=createStore(storage);assert.equal(store.draft.selectedTheme,'');assert.deepEqual(store.draft.selectedRecipes,original.selectedRecipes);assert.deepEqual(store.draft.checkedIngredientIds,original.checkedIngredientIds);
 assert.equal(normalizeRecipeTheme('unknown'),'');
 store.reset();assert.equal(store.draft.selectedTheme,'');
 for(const theme of ['prep','snack']){
  store.draft.selectedTheme=theme;store.saveDraft();
  store=createStore(storage);assert.equal(store.draft.selectedTheme,theme);
 }
});

test('테마 자료는 검토한 ID·원문명·허용값을 검사하고 원본 계산 자료를 바꾸지 않는다',async()=>{
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[catalog.entries[0],catalog.entries[0]]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],name:'다른 이름'}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:['healthy']}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:['all']}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:catalog.entries.slice(0,2)}),/모든 공개 메뉴/);
 const archived={...recipes[0],id:'archived',sourceName:'테팔 레시피북'};
 assert.equal(applyRecipeThemes([...recipes,archived],catalog).at(-1).themes.length,0);
 const read=async name=>JSON.parse(await readFile(new URL('../data/'+name,import.meta.url),'utf8'));
 const raw=await read('recipes.json'),themes=await read('recipe-themes.json'),review=await read('source/recipe-theme-review.json'),before=JSON.stringify(raw);
 const result=applyRecipeThemes(raw,themes);
 assert.equal(JSON.stringify(raw),before);
 result.forEach((r,i)=>{const {themes,...rest}=r;assert.deepEqual(rest,raw[i]);});
 const offered=result.filter(isOfferedRecipe);
 assert.equal(themes.entries.length,offered.length);
 assert.ok(offered.every(recipe=>recipe.themes.length>=1));
 assert.equal(review.entries.length,offered.length);
 const reviewed=new Map(review.entries.map(entry=>[entry.recipeId,entry]));
 for(const recipe of offered){
  const entry=reviewed.get(recipe.id);
  assert.ok(entry?.reason?.trim(),recipe.id);
  assert.deepEqual(recipe.themes,entry.themes,recipe.id);
  assert.ok((entry.previousThemes||[]).every(theme=>recipe.themes.includes(theme))||entry.removedThemeReason?.trim(),recipe.id);
 }
 for(const theme of RECIPE_THEMES)assert.ok(themes.entries.some(e=>e.themes.includes(theme.id)));
});

test('수박청과 수박에이드는 요리 준비 대신 간식·음료로 분류한다',async()=>{
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const catalog=JSON.parse(await readFile(new URL('../data/recipe-themes.json',import.meta.url),'utf8'));
 const result=applyRecipeThemes(raw,catalog);
 const watermelon=result.filter(recipe=>/수박청|수박에이드|수박주스/.test(recipe.name));
 assert.ok(watermelon.some(recipe=>recipe.id==='mincook-blog-601'));
 assert.ok(watermelon.length>=3);
 watermelon.forEach(recipe=>assert.deepEqual(recipe.themes,['snack'],recipe.id));
 const prepared=result.find(recipe=>recipe.id==='paik-uAShnbgCLSU');
 assert.ok(prepared.themes.includes('prep'));
});

test('테마 재생성은 전체 공개 메뉴의 개별 검토 기록을 빠짐없이 재현한다',()=>{
 const summary=JSON.parse(execFileSync(process.execPath,['scripts/curate-recipe-themes.mjs','--check'],{cwd:new URL('..',import.meta.url),encoding:'utf8'}));
 assert.equal(summary.reviewed,summary.offered);
 assert.equal(summary.unclassified,0);
 assert.ok(Object.values(summary.perTheme).every(count=>count>0));
});
