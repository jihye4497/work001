import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isOfferedRecipe} from '../js/catalog-exclusions.js';
import {searchMenus,recommend} from '../js/recommendations.js';
import {searchIngredients} from '../js/ingredients.js';
import {browseIngredients} from '../js/ingredient-browse.js';
import {aggregate} from '../js/shopping-list.js';
const read=async p=>JSON.parse(await readFile(new URL('../data/'+p,import.meta.url),'utf8'));
const [recipes,ingredients]=await Promise.all(['recipes.json','ingredients.json'].map(read));
test('사용자 제외 호떡메뉴/전용반죽은 탐색에서만 제외하고 저장메뉴 계산용 원본 보존',()=>{
 const recipe=recipes.find(r=>r.id==='mfds-cookrcp01-1112');assert.ok(recipe);
 assert.equal(isOfferedRecipe(recipe),false);
 assert.ok(!searchMenus(recipes,'약밥 닮은 호떡').some(r=>r.id===recipe.id));
 assert.deepEqual(searchIngredients(ingredients,'호떡반죽'),[]);
 for(const category of ['농산물','육·수산','기타','양념'])assert.ok(!browseIngredients(ingredients,category).some(i=>i.id==='mfds-ingredient-fa973b9a12df'));
 const draft={selectedIngredientIds:['mfds-ingredient-fa973b9a12df'],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소'};
 assert.deepEqual(recommend(ingredients,[recipe],draft),[]);
 const selected=[{recipeId:recipe.id,servings:1,times:1}],before=JSON.stringify(selected);
 assert.ok(aggregate(ingredients,recipes,selected,1).some(row=>row.uses.some(use=>use.name===recipe.name)));
 assert.equal(JSON.stringify(selected),before);
});

test('식약처·테팔은 추천/검색에서만 비공개 보관하고 기존 장보기 계산과 재료는 유지',()=>{
 const archived=recipes.filter(r=>r.id.startsWith('mfds-cookrcp01-')||r.sourceNote.startsWith('테팔 터보퀴진 레시피북'));
 assert.ok(archived.length>1000);
 assert.ok(archived.every(r=>!isOfferedRecipe(r)));
 assert.equal(recipes.filter(isOfferedRecipe).length,recipes.length-archived.length);
 const draft={selectedIngredientIds:ingredients.filter(i=>!i.isSeasoning).map(i=>i.id),activeInterestIds:[],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소'};
 assert.deepEqual(recommend(ingredients,archived,draft),[]);
 for(const r of archived)assert.ok(!searchMenus([r],r.name).length);
 const selected=[{recipeId:'kimchi-stew',times:1,servings:2},{recipeId:'mfds-cookrcp01-538',times:1,servings:2}];
 const before=JSON.stringify(selected);
 const result=aggregate(ingredients,recipes,selected,2);
 for(const selection of selected)assert.ok(result.some(row=>row.uses.some(use=>use.name===recipes.find(r=>r.id===selection.recipeId).name)));
 assert.equal(JSON.stringify(selected),before);
 assert.ok(searchIngredients(ingredients,'양파').length);
});
