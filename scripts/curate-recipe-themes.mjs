// Publish explicit editorial decisions only; no automatic theme inference or fallback.
import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {isOfferedRecipe} from '../js/catalog-exclusions.js';
import {applyRecipeThemes,RECIPE_THEMES} from '../js/recipe-themes.js';

const recipes=JSON.parse(await readFile('data/recipes.json','utf8'));
const review=JSON.parse(await readFile('data/source/recipe-theme-review.json','utf8'));
if(review.status!=='complete')throw Error('메뉴 테마 검토를 마친 뒤 반영해 주세요.');
if(!Array.isArray(review.entries)||review.entries.some(entry=>typeof entry.reason!=='string'||!entry.reason.trim()))throw Error('메뉴별 테마 분류 근거를 확인해 주세요.');
const offered=recipes.filter(isOfferedRecipe),offeredIds=new Set(offered.map(recipe=>recipe.id));
if(review.entries.some(entry=>!offeredIds.has(entry.recipeId)))throw Error('공개 메뉴의 테마만 등록해 주세요.');
if(review.entries.some(entry=>(entry.previousThemes||[]).some(theme=>!entry.themes.includes(theme))&&(typeof entry.removedThemeReason!=='string'||!entry.removedThemeReason.trim())))throw Error('기존 테마의 변경 근거를 확인해 주세요.');
const byId=new Map(review.entries.map(entry=>[entry.recipeId,entry]));
if(byId.size!==review.entries.length)throw Error('메뉴 테마 분류가 중복됐어요.');
if(byId.size!==offeredIds.size||offered.some(recipe=>!byId.has(recipe.id)))throw Error('모든 공개 메뉴의 테마를 확인해 주세요.');
const catalog={
 reviewedOn:review.reviewedOn,
 note:'국가·요리 스타일과 식사 맥락을 함께 사용하는 편집 테마. 기존 음식 분류와 검토 기록을 바탕으로 중복 지정을 허용한다. 음식의 기원이나 영양·건강 등급을 확정하는 정보가 아니다.',
 entries:offered.map(recipe=>byId.get(recipe.id)).filter(Boolean).map(({recipeId,name,themes,unclassifiedReason})=>({recipeId,name,themes,...(!themes.length?{unclassifiedReason}:{})}))
};
const tagged=applyRecipeThemes(recipes,catalog).filter(isOfferedRecipe);
if(process.argv.includes('--check')){
 const current=JSON.parse(await readFile('data/recipe-themes.json','utf8'));
 if(!isDeepStrictEqual(current,catalog))throw Error('테마 검토 기록과 공개 자료가 달라요.');
}else await writeFile('data/recipe-themes.json',JSON.stringify(catalog,null,2)+'\n');
console.log(JSON.stringify({offered:offered.length,reviewed:tagged.length,unclassified:tagged.filter(recipe=>!recipe.themes.length).length,perTheme:Object.fromEntries(RECIPE_THEMES.map(theme=>[theme.label,tagged.filter(recipe=>recipe.themes.includes(theme.id)).length]))}));
