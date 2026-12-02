import { representativeIngredient } from './ingredient-matching.js';
import {isOfferedIngredient} from './catalog-exclusions.js';
import {applyRecipeThemes} from './recipe-themes.js';
import { preparedIngredientKind } from './prepared-ingredients.js';
import { ingredientDisplayName } from './ingredient-display-names.js';
import { isCookingWater, ingredientSearchTerms } from './ingredient-aliases.js';
import { applyRecipeImages } from './recipe-images.js';
import { applyRecipeCategories } from './recipe-filters.js';
import { primaryIngredientIds } from './ingredient-matching.js';
import { applyRecipeDisplayNames } from './recipe-display-names.js';
import { applyCalculationBasis } from './recipe-calculation-basis.js';
export const CATEGORIES = ['채소·버섯', '육류·해산물', '두부·계란·기타', '양념·조미료'];

export function validateData(ingredients, recipes) {
  if (!Array.isArray(ingredients) || !Array.isArray(recipes)) throw new Error('데이터 형식이 올바르지 않아요.');
  const ids = new Set();
  for (const i of ingredients) {
    if (!i || typeof i.id !== 'string' || !i.id || ids.has(i.id) || typeof i.name !== 'string' || !i.name ||
      !CATEGORIES.includes(i.category) || !Array.isArray(i.aliases) || !i.aliases.every(x => typeof x === 'string') ||
      typeof i.isSeasoning !== 'boolean' || typeof i.isQuickPick !== 'boolean') throw new Error('재료 데이터를 확인해 주세요.');
    ids.add(i.id);
  }
  const recipeIds = new Set();
  for (const r of recipes) {
    if (!r || typeof r.id !== 'string' || !r.id || recipeIds.has(r.id) || typeof r.name !== 'string' || !r.name ||
      !Number.isFinite(r.baseServings) || r.baseServings <= 0 || !Array.isArray(r.ingredients) || !r.ingredients.length ||
      typeof r.cookingType !== 'string' || !r.cookingType || typeof r.sourceNote !== 'string' || !r.sourceNote ||
      !(r.imagePath === null || typeof r.imagePath === 'string') ||
      !(r.cookMinutes === null || (Number.isFinite(r.cookMinutes) && r.cookMinutes > 0))) throw new Error('메뉴 데이터를 확인해 주세요.');
    recipeIds.add(r.id);
    if(r.calculationMode!==undefined&&!['batch','servings'].includes(r.calculationMode))throw new Error('메뉴 계산 기준을 확인해 주세요.');
    if(r.batchSummary!==undefined&&(typeof r.batchSummary!=='string'||!r.batchSummary.trim()))throw new Error('제조량 안내를 확인해 주세요.');
    if(r.servingsBasisLabel!==undefined&&(typeof r.servingsBasisLabel!=='string'||!r.servingsBasisLabel.trim()||r.servingsBasisLabel.length>40))throw new Error('주메뉴 인분 기준을 확인해 주세요.');
    if(r.accompanimentNote!==undefined&&(typeof r.accompanimentNote!=='string'||!r.accompanimentNote.trim()||r.accompanimentNote.length>300))throw new Error('곁들임 재료 안내를 확인해 주세요.');
    if(Array.isArray(r.components)&&r.components.some(c=>c&&(c.quantityUnknown!==undefined&&typeof c.quantityUnknown!=='boolean'||c.usesComponentId!==undefined&&(!r.components.some(base=>base.id===c.usesComponentId)||c.usesComponentId===c.id))))throw new Error('메뉴 구성의 연결을 확인해 주세요.');
    if(r.components!==undefined&&(!Array.isArray(r.components)||r.components.length<2||r.components.some(c=>!c||typeof c.id!=='string'||!c.id||typeof c.name!=='string'||!c.name||!['servings','batch'].includes(c.mode))||new Set(r.components.map(c=>c.id)).size!==r.components.length||r.components.filter(c=>c.mode==='servings').length>1||r.ingredients.some(i=>!i||!r.components.some(c=>c.id===i.componentId))))throw new Error('메뉴별 계산 구성을 확인해 주세요.');
    if (r.servingsRangeBasis !== undefined && (r.servingsRangeBasis !== 'user-confirmed-min' || !r.servingsRange || typeof r.servingsEvidence !== 'string' || !r.servingsEvidence.trim())) throw new Error('사용자 확인 인분 계산 근거를 확인해 주세요.');
    if (r.servingsRange !== undefined && (!Number.isFinite(r.servingsRange?.min) || !Number.isFinite(r.servingsRange?.max) || r.servingsRange.min <= 0 || r.servingsRange.min >= r.servingsRange.max || (r.servingsRangeBasis === 'user-confirmed-min' ? r.baseServings !== r.servingsRange.min : !Number.isInteger(r.servingsRange.min) || !Number.isInteger(r.servingsRange.max) || r.baseServings !== r.servingsRange.max) || r.servingsStatus !== 'explicit')) throw new Error('원문 인분 범위와 계산 기준을 확인해 주세요.');
    if (r.servingsStatus !== undefined && !['explicit', 'estimated', 'user-confirmed'].includes(r.servingsStatus)) throw new Error('인분 확인 상태를 확인해 주세요.');
    if (['estimated','user-confirmed'].includes(r.servingsStatus) && (typeof r.servingsEvidence !== 'string' || !r.servingsEvidence.trim())) throw new Error('인분의 근거를 확인해 주세요.');
    for (const i of r.ingredients) {
      if (!i || !ids.has(i.ingredientId) || !(i.amount === null || (Number.isFinite(i.amount) && i.amount >= 0)) ||
        !(i.unit === null || (typeof i.unit === 'string' && i.unit.length > 0)) ||
        !(i.note === null || typeof i.note === 'string')) throw new Error('메뉴별 재료량을 확인해 주세요.');
    }
  }
  return { ingredients, recipes };
}

export function searchIngredients(ingredients, query) {
  const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ko').replace(/[\s()]/g,'');
  const q = normalize(query);
  if (!q) return [];
  const byId=new Map(ingredients.map(i=>[i.id,i]));
  return [...new Map(ingredients.filter(i => isOfferedIngredient(i) && !isCookingWater(i) && !preparedIngredientKind(i) && [i.name, ingredientDisplayName(i), ingredientDisplayName(representativeIngredient(i,byId)), ...i.aliases, ...ingredientSearchTerms(i)].some(n => normalize(n).includes(q))).map(i=>{const representative=representativeIngredient(i,byId);return [representative.id,representative];})).values()];
}

export async function loadData() {
  const urls = ['../data/ingredients.json', '../data/recipes.json', '../data/recipe-categories.json', '../data/recipe-images.json', '../data/generated-recipe-images.json', '../data/recipe-themes.json'];
  const data = await Promise.all(urls.map(async path => {
    const response = await fetch(new URL(path, import.meta.url));
    if (!response.ok) throw new Error('데이터를 불러오지 못했어요.');
    return response.json();
  }));
  const byId=new Map(data[0].map(i=>[i.id,i]));
  const recipes=applyRecipeImages(applyRecipeThemes(applyRecipeCategories(data[1],data[2]),data[5]),data[3],data[4]).map(r=>({...r,primaryIngredientIds:primaryIngredientIds(r,byId)}));
  return validateData(data[0],applyCalculationBasis(applyRecipeDisplayNames(recipes)));
}

// Display-only curation; imported ingredient definitions remain unchanged.
const QUICK_PICK_NAMES = {
  '채소·버섯': ['양파','팽이버섯','감자','당근','애호박','대파','청양고추','풋고추','표고버섯','단호박','마늘','양배추','오이','무','콩나물','시금치','브로콜리','깻잎','새송이버섯','양송이버섯'],
  '육류·해산물': ['오징어','돼지 앞다리살','새우','국멸치','소고기','삼겹살','닭다릿살','닭 가슴살','고등어','갈치','연어','꽃게','바지락','홍합','굴','낙지','주꾸미','베이컨','돼지고기 목심','소고기 다짐육'],
  '두부·계란·기타': ['계란','두부','쌀','김치','밥','순두부','연두부','우유','치즈','플레인 요거트','당면','소면','스파게티','어묵','떡','누룽지','밀가루','부침가루','전분','라이스페이퍼'],
  '양념·조미료': ['식용유','소금','후추가루','고추장','고춧가루','설탕','물엿','맛술','다진 마늘','참기름','된장','카레 가루','간장','국간장','식초','참깨','올리브유','굴소스','액젓','마요네즈']
};
export function quickPickIngredients(ingredients, category) {
  const group = ingredients.filter(i => i.category === category);
  return (QUICK_PICK_NAMES[category] || []).map(name => group.find(i => i.name === name)).filter(Boolean);
}
