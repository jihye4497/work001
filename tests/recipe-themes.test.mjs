import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {RECIPE_THEMES,applyRecipeThemes,normalizeRecipeTheme} from '../js/recipe-themes.js';
import {recommend,searchMenus,MODES} from '../js/recommendations.js';
import {createStore,defaultDraft,KEYS} from '../js/storage.js';
const ingredients=[{id:'tofu',name:'두부',aliases:[],isSeasoning:false},{id:'onion',name:'양파',aliases:[],isSeasoning:false}];
const recipes=['a','b','c'].map((id,i)=>({id,name:['두부 요리','양파두부 요리','미분류 요리'][i],baseServings:1,foodCategories:['반찬'],ingredients:[{ingredientId:'tofu',amount:100,unit:'g',note:null},...(i===1?[{ingredientId:'onion',amount:50,unit:'g',note:null}]:[])]}));
const catalog={entries:[{recipeId:'a',name:'두부 요리',themes:['home','light']},{recipeId:'b',name:'양파두부 요리',themes:['delivery']}]};
const tagged=applyRecipeThemes(recipes,catalog);
const draft=mode=>({...defaultDraft(mode),selectedIngredientIds:['tofu'],activeInterestIds:['tofu']});

test('테마는 중복 태깅하고 미분류는 전체에서만 표시, 재료 조건·순위 보존',()=>{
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
});

test('테마 자료는 검토한 ID·원문명·허용값을 검사하고 원본 계산 자료를 바꾸지 않는다',async()=>{
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[catalog.entries[0],catalog.entries[0]]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],name:'다른 이름'}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:['healthy']}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:['all']}]}));
 const read=async name=>JSON.parse(await readFile(new URL('../data/'+name,import.meta.url),'utf8'));
 const raw=await read('recipes.json'),themes=await read('recipe-themes.json'),before=JSON.stringify(raw);
 const result=applyRecipeThemes(raw,themes);
 assert.equal(JSON.stringify(raw),before);
 result.forEach((r,i)=>{const {themes,...rest}=r;assert.deepEqual(rest,raw[i]);});
 assert.equal(themes.entries.length,73);
 for(const theme of RECIPE_THEMES)assert.ok(themes.entries.some(e=>e.themes.includes(theme.id)));
});
