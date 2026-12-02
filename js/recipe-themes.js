// Editorial meal ideas, not nutritional or health ratings.
import {isOfferedRecipe} from './catalog-exclusions.js';
export const RECIPE_THEMES=[
 {id:'home',label:'집밥 한 상',description:'익숙한 국과 반찬으로 차리는 집밥이에요.'},
 {id:'delivery',label:'배달 대신',description:'사 먹던 메뉴를 집에서 만들어 봐요.'},
 {id:'special',label:'근사한 한 끼',description:'평소와 다른 한 접시를 준비해 봐요.'},
 {id:'light',label:'가볍게 한 끼',description:'채소·두부 중심으로 골랐어요.'},
 {id:'prep',label:'요리 준비',description:'다른 요리에 쓰는 양념장·소스·육수를 만들어요.'},
 {id:'snack',label:'간식·음료',description:'간식과 디저트, 음료를 골라보세요.'}
];
export const normalizeRecipeTheme=value=>value==='all'||RECIPE_THEMES.some(t=>t.id===value)?value:'';
export const matchesRecipeTheme=(recipe,value)=>!normalizeRecipeTheme(value)||value==='all'||recipe.themes?.includes(value)===true;
export function applyRecipeThemes(recipes,catalog){
 if(!catalog||!Array.isArray(catalog.entries))throw Error('메뉴 테마를 확인해 주세요.');
 const byId=new Map(recipes.map(r=>[r.id,r])),entries=new Map();
 for(const entry of catalog.entries){
  if(entries.has(entry.recipeId)||byId.get(entry.recipeId)?.name!==entry.name||!Array.isArray(entry.themes)||!entry.themes.length||new Set(entry.themes).size!==entry.themes.length||!entry.themes.every(t=>RECIPE_THEMES.some(theme=>theme.id===t)))throw Error('메뉴 테마 검토가 필요해요.');
  entries.set(entry.recipeId,entry);
 }
 if(recipes.some(recipe=>isOfferedRecipe(recipe)&&!entries.has(recipe.id)))throw Error('모든 공개 메뉴의 테마를 확인해 주세요.');
 return recipes.map(recipe=>({...recipe,themes:[...(entries.get(recipe.id)?.themes||[])]}));
}
