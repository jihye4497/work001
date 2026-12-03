import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {RECIPE_THEMES,applyRecipeThemes,normalizeRecipeTheme} from '../js/recipe-themes.js';
import {recommend,searchMenus,browseMenus,MODES} from '../js/recommendations.js';
import {createStore,defaultDraft,KEYS} from '../js/storage.js';
import {isOfferedRecipe} from '../js/catalog-exclusions.js';
const ingredients=[{id:'tofu',name:'두부',aliases:[],isSeasoning:false},{id:'onion',name:'양파',aliases:[],isSeasoning:false}];
const recipes=['a','b','c'].map((id,i)=>({id,name:['두부 요리','양파두부 요리','두부 특별 요리'][i],baseServings:1,foodCategories:['반찬'],ingredients:[{ingredientId:'tofu',amount:100,unit:'g',note:null},...(i===1?[{ingredientId:'onion',amount:50,unit:'g',note:null}]:[])]}));
const catalog={entries:[{recipeId:'a',name:'두부 요리',themes:['korean','light']},{recipeId:'b',name:'양파두부 요리',themes:['western']},{recipeId:'c',name:'두부 특별 요리',themes:['korean','special']}]};
const tagged=applyRecipeThemes(recipes,catalog);
const draft=mode=>({...defaultDraft(mode),selectedIngredientIds:['tofu'],activeInterestIds:['tofu']});

test('테마는 승인된 국가·스타일 여덟 가지를 정해진 순서로 표시한다',()=>{
 assert.deepEqual(RECIPE_THEMES,[
  {id:'korean',label:'한식'},{id:'chinese',label:'중식'},{id:'japanese',label:'일식'},
  {id:'western',label:'양식'},{id:'world',label:'그 밖의 나라 요리'},{id:'fusion',label:'퓨전'},
  {id:'special',label:'근사한 한 끼'},{id:'light',label:'가벼운 한 끼'}
 ]);
 for(const theme of RECIPE_THEMES)assert.equal(normalizeRecipeTheme(theme.id),theme.id);
 assert.equal(normalizeRecipeTheme('all'),'all');
 assert.equal(normalizeRecipeTheme(''),'');
});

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
 const original={...draft(MODES[0]),selectedRecipes:[{recipeId:'a',times:2,servings:3}],checkedIngredientIds:['tofu'],selectedFoodCategories:['반찬'],manualIngredientIds:['tofu'],suppressedAutoIngredientIds:['onion'],excludedShoppingIngredientIds:['onion'],menuQuery:'기존 검색'};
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
 for(const {id:theme} of RECIPE_THEMES){
  store.draft.selectedTheme=theme;store.saveDraft();
  store=createStore(storage);assert.equal(store.draft.selectedTheme,theme);
 }
});

test('삭제된 옛 테마는 필터만 비우고 메뉴·재료·수량·다른 선택과 설정을 보존한다',()=>{
 for(const selectedTheme of ['home','delivery','prep','snack']){
  const original={...draft(MODES[1]),selectedTheme,selectedRecipes:[{recipeId:'a',times:2,servings:3,componentBatches:{sauce:2}}],checkedIngredientIds:['tofu'],selectedFoodCategories:['반찬'],manualIngredientIds:['tofu'],suppressedAutoIngredientIds:['onion'],excludedShoppingIngredientIds:['onion'],menuQuery:'기존 검색'};
  const preferences={schemaVersion:1,excludedRecipeIds:['b'],pantryIngredientIds:['onion']};
  const settings={'기본 식사 인원':3,'기본 추천 방식':MODES[1]};
  const memory=new Map([[KEYS.draft,JSON.stringify(original)],[KEYS.preferences,JSON.stringify(preferences)],[KEYS.settings,JSON.stringify(settings)]]);
  const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
  let store=createStore(storage);
  assert.deepEqual(store.draft,{...original,selectedTheme:''},selectedTheme);
  assert.deepEqual(store.settings,settings);assert.deepEqual(store.pantryIngredientIds,preferences.pantryIngredientIds);assert.deepEqual(store.excludedRecipeIds,preferences.excludedRecipeIds);
  assert.equal(store.warnings.length,0);store.saveDraft();store=createStore(storage);
  assert.deepEqual(store.draft,{...original,selectedTheme:''},selectedTheme);
  assert.equal(memory.get(KEYS.preferences),JSON.stringify(preferences));
 }
});

test('테마 자료는 검토한 ID·원문명·허용값을 검사한다',()=>{
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[catalog.entries[0],catalog.entries[0]]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{recipeId:'unknown',themes:['korean']}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],name:'다른 이름'}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:['healthy']}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:['all']}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:['korean','korean']}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:[]}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:[],unclassifiedReason:'   '}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[{...catalog.entries[0],themes:[],unclassifiedReason:1}]}));
 assert.throws(()=>applyRecipeThemes(recipes,{entries:catalog.entries.slice(0,2)}),/모든 공개 메뉴/);
 const archived={...recipes[0],id:'archived',sourceName:'테팔 레시피북'};
 assert.equal(applyRecipeThemes([...recipes,archived],catalog).at(-1).themes.length,0);
});

test('분류 보류 사유가 있는 메뉴는 전체에만 보이며 검토 기록 없이 누락할 수 없다',()=>{
 const allOnly={...catalog.entries[1],themes:[],unclassifiedReason:'국가를 판단하기 어려운 소스'};
 const result=applyRecipeThemes(recipes,{entries:[catalog.entries[0],allOnly,catalog.entries[2]]});
 assert.deepEqual(result[1].themes,[]);
 assert.ok(browseMenus(result).some(recipe=>recipe.id==='b'));
 assert.ok(browseMenus(result,'','all').some(recipe=>recipe.id==='b'));
 assert.equal(searchMenus(result,'양파')[0].id,'b');
 for(const {id} of RECIPE_THEMES)assert.ok(browseMenus(result,'',id).every(recipe=>recipe.id!=='b'));
 for(const mode of MODES){
  assert.ok(recommend(ingredients,result,draft(mode)).some(item=>item.recipe.id==='b'));
  assert.ok(recommend(ingredients,result,{...draft(mode),selectedTheme:'all'}).some(item=>item.recipe.id==='b'));
  for(const {id} of RECIPE_THEMES)assert.ok(recommend(ingredients,result,{...draft(mode),selectedTheme:id}).every(item=>item.recipe.id!=='b'));
 }
 assert.throws(()=>applyRecipeThemes(recipes,{entries:[catalog.entries[0],catalog.entries[2]]}),/모든 공개 메뉴/);
});

test('공개 테마는 모든 메뉴의 검토 기록과 연결되고 원본 계산 자료를 바꾸지 않는다',async()=>{
 const read=async name=>JSON.parse(await readFile(new URL('../data/'+name,import.meta.url),'utf8'));
 const raw=await read('recipes.json'),themes=await read('recipe-themes.json'),review=await read('source/recipe-theme-review.json'),before=JSON.stringify(raw);
 const result=applyRecipeThemes(raw,themes);
 assert.equal(JSON.stringify(raw),before);
 result.forEach((r,i)=>{const {themes,...rest}=r;assert.deepEqual(rest,raw[i]);});
 const offered=result.filter(isOfferedRecipe);
 assert.equal(themes.entries.length,offered.length);
 const published=new Map(themes.entries.map(entry=>[entry.recipeId,entry]));
 assert.ok(offered.every(recipe=>recipe.themes.length>=1||published.get(recipe.id)?.unclassifiedReason?.trim()));
 assert.equal(review.entries.length,offered.length);
 const reviewed=new Map(review.entries.map(entry=>[entry.recipeId,entry]));
 for(const recipe of offered){
  const entry=reviewed.get(recipe.id);
  assert.ok(entry?.reason?.trim(),recipe.id);
  assert.deepEqual(recipe.themes,entry.themes,recipe.id);
  if(!recipe.themes.length)assert.equal(published.get(recipe.id).unclassifiedReason,entry.unclassifiedReason,recipe.id);
  assert.ok((entry.previousThemes||[]).every(theme=>recipe.themes.includes(theme))||entry.removedThemeReason?.trim(),recipe.id);
 }
 for(const theme of RECIPE_THEMES)assert.ok(themes.entries.some(e=>e.themes.includes(theme.id)));
});

test('실제 팟타이·분짜·짜장·일식 돈가스·고추장 라구 파스타의 국가·퓨전 분류를 유지한다',async()=>{
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const catalog=JSON.parse(await readFile(new URL('../data/recipe-themes.json',import.meta.url),'utf8'));
 const byId=new Map(applyRecipeThemes(raw,catalog).map(recipe=>[recipe.id,recipe]));
 const examples=[
  ['paik-gJDxWPoMHgo',['world']],
  ['mincook-blog-160',['world']],
  ['mincook-blog-336',['world']],
  ['mincook-blog-79',['chinese']],
  ['mincook-blog-74',['japanese']],
  ['mincook-blog-576',['western','fusion']]
 ];
 for(const [id,expected] of examples){
  const recipe=byId.get(id);assert.ok(recipe,id);
  for(const theme of expected)assert.ok(recipe.themes.includes(theme),`${recipe.name}: ${theme}`);
 }
 const watermelon=byId.get('mincook-blog-601');assert.ok(watermelon);
 assert.deepEqual(watermelon.themes,[]);
 assert.ok(catalog.entries.find(entry=>entry.recipeId===watermelon.id).unclassifiedReason?.trim());
});

test('실제 계란·맑은국과 참간초파스타는 검토한 가벼운 한 끼 여부를 유지한다',async()=>{
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const catalog=JSON.parse(await readFile(new URL('../data/recipe-themes.json',import.meta.url),'utf8'));
 const byId=new Map(applyRecipeThemes(raw,catalog).map(recipe=>[recipe.id,recipe]));
 for(const id of ['eonam-wDZS0lf9ciw','mincook-blog-297','paik-SeUG8iRDE_g']){
  const recipe=byId.get(id);assert.ok(recipe,id);assert.ok(recipe.themes.includes('light'),recipe.name);
 }
 const pasta=byId.get('eonam-JbN-06OodeI');assert.ok(pasta);
 assert.ok(!pasta.themes.includes('light'),pasta.name);
});

test('국가를 판단하기 어려운 수박청과 수박에이드는 전체에서만 찾는다',async()=>{
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const catalog=JSON.parse(await readFile(new URL('../data/recipe-themes.json',import.meta.url),'utf8'));
 const result=applyRecipeThemes(raw,catalog);
 const watermelon=result.filter(recipe=>/수박청|수박에이드|수박주스/.test(recipe.name));
 assert.ok(watermelon.some(recipe=>recipe.id==='mincook-blog-601'));
 assert.ok(watermelon.length>=3);
 watermelon.forEach(recipe=>assert.deepEqual(recipe.themes,[],recipe.id));
 for(const recipe of watermelon)assert.ok(catalog.entries.find(entry=>entry.recipeId===recipe.id).unclassifiedReason?.trim());
});

test('테마 재생성은 전체 공개 메뉴의 개별 검토 기록을 빠짐없이 재현한다',()=>{
 const summary=JSON.parse(execFileSync(process.execPath,['scripts/curate-recipe-themes.mjs','--check'],{cwd:new URL('..',import.meta.url),encoding:'utf8'}));
 assert.equal(summary.reviewed,summary.offered);
 assert.ok(Number.isInteger(summary.unclassified)&&summary.unclassified>=0);
 assert.ok(Object.values(summary.perTheme).every(count=>count>0));
});
