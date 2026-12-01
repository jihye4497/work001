import {recipeSource} from './recipe-sources.js';
// 2026-12-01 user approval: privately archive MFDS/Tefal in discovery only.
// Keep raw recipes, ingredient definitions, saved selections and calculation access.
const ARCHIVED_SOURCES=new Set(['식품의약품안전처','테팔 레시피북']);
export const isOfferedRecipe=recipe=>!recipe.id.startsWith('mfds-cookrcp01-')&&!ARCHIVED_SOURCES.has(recipeSource(recipe)?.name);
export const isOfferedIngredient=ingredient=>!['mfds-ingredient-fa973b9a12df','mincook-ingredient-ac42d40730f5','mincook-ingredient-e3213eb3c849'].includes(ingredient.id);
