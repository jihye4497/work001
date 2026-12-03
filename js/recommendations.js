import { ingredientDisplayName } from './ingredient-display-names.js';
import {isOfferedRecipe} from './catalog-exclusions.js';
import { preparedPurchase } from './prepared-ingredients.js';
import { matchIngredient, primaryIngredientIds, representativeIngredient } from './ingredient-matching.js';
import { isCookingWater } from './ingredient-aliases.js';
import { recipeSource } from './recipe-sources.js';
import {matchesRecipeTheme} from './recipe-themes.js';
const sourcePriority=recipe=>Number(recipeSource(recipe)?.name==='식품의약품안전처');
const menuNameOrder=(a,b)=>sourcePriority(a)-sourcePriority(b)||a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id);
export const MODES=['추가 구매 최소','관심 재료 활용'];
export const MODE_LABELS=['추가 구매 최소','고른 재료 활용'];
export const LEGACY_MODES=['재료 최대 활용형','추가 재료 최소형','여러 끼 식단형','세 가지 모두 비교'];
export const normalizeMode=mode=>mode==='재료 최대 활용형'?MODES[1]:MODES.includes(mode)?mode:MODES[0];
export const MODE_DESCRIPTIONS=[
  '우리 집 재료와 장바구니 재료를 활용하는 메뉴를 찾아요. 그 밖에 더 사야 할 재료가 적은 메뉴부터 추천해요.',
  '장바구니 재료 중 활용하고 싶은 재료를 선택해 보세요. 선택한 재료가 모두 들어가는 메뉴를 찾고, 그 재료를 주재료로 쓰는 메뉴부터 추천해요.'
];
export function recommend(ingredients,recipes,draft,excludedRecipeIds=[],pantryIds=[]) {
  const byId=new Map(ingredients.map(i=>[i.id,i]));
  const general=new Set(ingredients.filter(i=>!representativeIngredient(i,byId).isSeasoning).map(i=>i.id));
  const planned=draft.selectedIngredientIds.filter(id=>general.has(id));
  const mode=normalizeMode(draft.activeRecommendationMode);
  const active=mode===MODES[0]?[...new Set([...planned,...pantryIds.filter(id=>general.has(id))])]:(draft.activeInterestIds??planned).filter(id=>planned.includes(id));
  if(!active.length)return [];
  const selected=new Set(draft.selectedRecipes.map(s=>s.recipeId)),excluded=new Set(excludedRecipeIds);
  const categories=draft.selectedFoodCategories||[],result=[];
  for(const recipe of recipes) {
    if(!isOfferedRecipe(recipe))continue;
    if(!matchesRecipeTheme(recipe,draft.selectedTheme))continue;
    if(selected.has(recipe.id)||excluded.has(recipe.id)||(categories.length&&!recipe.foodCategories?.some(c=>categories.includes(c))))continue;
    const ids=[...new Set(recipe.ingredients.map(i=>i.ingredientId))].filter(id=>general.has(id));
    const primary=new Set(recipe.primaryIngredientIds??primaryIngredientIds(recipe,byId));
    const assignments=[],taken=new Set();
    for(const score of [2,1])for(const target of active) {
      if(assignments.some(a=>a.target===target))continue;
      const source=ids.find(id=>!taken.has(id)&&matchIngredient(id,target,recipe,byId)===score);
      if(source){assignments.push({source,target,score});taken.add(source);}
    }
    if(!assignments.length||(mode===MODES[1]&&assignments.length!==active.length))continue;
    const replacements={};for(const a of assignments)if(a.source!==a.target)replacements[a.source]=a.target;
    const owned=[],extra=[];
    for(const source of ids) {
      const assignment=assignments.find(a=>a.source===source);
      const effective=assignment?.target||source;
      const ownedId=pantryIds.find(target=>matchIngredient(effective,target,recipe,byId)===2)||(!assignment&&pantryIds.find(target=>matchIngredient(source,target,recipe,byId)===1));
      if(ownedId){owned.push(ownedId);if(!replacements[source]&&source!==ownedId)replacements[source]=ownedId;}
      else if(!planned.some(target=>matchIngredient(source,target,recipe,byId)>0))extra.push(source);
    }
    if(mode===MODES[0]) for(const id of new Set(recipe.ingredients.map(i=>i.ingredientId))) {
      if(byId.get(id)?.isSeasoning && !isCookingWater(byId.get(id)) && ![...draft.selectedIngredientIds,...pantryIds].some(target=>matchIngredient(id,target,recipe,byId)>0)) extra.push(id);
    }
    const mains=assignments.filter(a=>primary.has(a.source)).map(a=>a.target),uniqueOwned=[...new Set(owned)];
    const names=values=>values.map(id=>ingredientDisplayName(preparedPurchase(recipe.ingredients.find(i=>i.ingredientId===id)||{ingredientId:id},recipe,byId)?.ingredient||byId.get(id))).join('·');
    result.push({recipe,matches:assignments.map(a=>a.target),mainMatches:mains,owned:uniqueOwned,shared:uniqueOwned,extra,replacements,
      substitutionCount:assignments.filter(a=>a.score===1).length,
      reasons:[mains.length?names(mains)+' 주재료 활용':names(assignments.map(a=>a.target))+' 재료 활용',
        '우리 집 재료 '+uniqueOwned.length+'종 활용 · '+(extra.length?'추가 구매 '+extra.length+'종':'추가 구매 없음'),
        ...Object.entries(replacements).map(([from,to])=>ingredientDisplayName(byId.get(from))+' → '+ingredientDisplayName(byId.get(to))+' 활용')]});
  }
  // Keep every eligible recipe; prefer other sources, then retain each mode's ordering.
  result.sort((a,b)=>sourcePriority(a.recipe)-sourcePriority(b.recipe)||(mode===MODES[0]?a.extra.length-b.extra.length||b.owned.length-a.owned.length||b.mainMatches.length-a.mainMatches.length:b.mainMatches.length-a.mainMatches.length||b.owned.length-a.owned.length||a.extra.length-b.extra.length)||a.substitutionCount-b.substitutionCount||a.recipe.name.localeCompare(b.recipe.name,'ko')||a.recipe.id.localeCompare(b.recipe.id));
  return result;
}
export function searchMenus(recipes,query) {
  const normalize=value=>value.normalize('NFKC').toLocaleLowerCase('ko').replace(/[\s\p{P}\p{S}]+/gu,'');
  const q=normalize(query);
  return q?recipes.filter(r=>isOfferedRecipe(r)&&[r.name,r.name.replace(/[&＆]/g,'와'),r.name.replace(/[&＆]/g,'과')].some(name=>normalize(name).includes(q))).sort(menuNameOrder):[];
}
export function browseMenus(recipes,query='',selectedTheme='',selectedFoodCategories=[]) {
  const items=query.trim()?searchMenus(recipes,query):recipes.filter(isOfferedRecipe).sort(menuNameOrder);
  return items.filter(recipe=>matchesRecipeTheme(recipe,selectedTheme)&&(!selectedFoodCategories.length||recipe.foodCategories?.some(category=>selectedFoodCategories.includes(category))));
}
export function recipeAvailability(recipe,ingredients,pantryIds) {
  const byId=new Map(ingredients.map(i=>[i.id,i])),owned=[],buy=[];
  for(const id of new Set(recipe.ingredients.map(i=>i.ingredientId))) {
    const original=byId.get(id),ingredient=preparedPurchase(recipe.ingredients.find(i=>i.ingredientId===id),recipe,byId)?.ingredient||original;if(!ingredient||ingredient.isSeasoning)continue;
    (pantryIds.some(target=>matchIngredient(id,target,recipe,byId)>0)?owned:buy).push(ingredientDisplayName(ingredient));
  }
  return {owned,buy};
}
export function replacementsFor(recipe,ingredients,targets) {
  const byId=new Map(ingredients.map(i=>[i.id,i])),replacements={};
  for(const item of recipe.ingredients){const target=targets.find(id=>matchIngredient(item.ingredientId,id,recipe,byId)===2)||targets.find(id=>matchIngredient(item.ingredientId,id,recipe,byId)===1);if(target&&target!==item.ingredientId)replacements[item.ingredientId]=target;}
  return replacements;
}
export function pageResults(results,visible=8){return {items:results.slice(0,visible),hasMore:results.length>visible};}
