// Editorial meal ideas, not nutritional or health ratings.
import {isOfferedRecipe} from './catalog-exclusions.js';
export const RECIPE_THEMES=[
 {id:'korean',label:'한식'},
 {id:'chinese',label:'중식'},
 {id:'japanese',label:'일식'},
 {id:'western',label:'양식'},
 {id:'world',label:'그 밖의 나라 요리'},
 {id:'fusion',label:'퓨전'},
 {id:'special',label:'근사한 한 끼'},
 {id:'light',label:'가벼운 한 끼'}
];
export const normalizeRecipeTheme=value=>value==='all'||RECIPE_THEMES.some(t=>t.id===value)?value:'';
export const matchesRecipeTheme=(recipe,value)=>!normalizeRecipeTheme(value)||value==='all'||recipe.themes?.includes(value)===true;
export function applyRecipeThemes(recipes,catalog){
 if(!catalog||!Array.isArray(catalog.entries))throw Error('메뉴 테마를 확인해 주세요.');
 const byId=new Map(recipes.map(r=>[r.id,r])),entries=new Map();
 for(const entry of catalog.entries){
  if(!entry||entries.has(entry.recipeId)||!byId.has(entry.recipeId)||byId.get(entry.recipeId).name!==entry.name||!Array.isArray(entry.themes)||(!entry.themes.length&&(typeof entry.unclassifiedReason!=='string'||!entry.unclassifiedReason.trim()))||new Set(entry.themes).size!==entry.themes.length||!entry.themes.every(t=>RECIPE_THEMES.some(theme=>theme.id===t)))throw Error('메뉴 테마 검토가 필요해요.');
  entries.set(entry.recipeId,entry);
 }
 if(recipes.some(recipe=>isOfferedRecipe(recipe)&&!entries.has(recipe.id)))throw Error('모든 공개 메뉴의 테마를 확인해 주세요.');
 return recipes.map(recipe=>({...recipe,themes:[...(entries.get(recipe.id)?.themes||[])]}));
}
