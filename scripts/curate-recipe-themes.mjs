// Initial reviewed IDs only. Never infer themes for new recipes by keyword.
import {readFile,writeFile} from 'node:fs/promises';
import {isOfferedRecipe} from '../js/catalog-exclusions.js';
import {applyRecipeThemes} from '../js/recipe-themes.js';
const recipes=JSON.parse(await readFile('data/recipes.json','utf8'));
const groups={
 home:['paik-ffuakdFmuh4','paik-Eino3yP-Wk0','paik-vG07DHeNH9c','paik-dXN1dlsYdJI','caden-6Ljb9ZqAmF8','caden-mw7pftQHqlQ','caden-SNimRYX9YaQ','caden-u3v0zLwySd4','eonam-As8bN8Yr8oQ','mincook-blog-717','mincook-blog-713','mincook-blog-681','mincook-blog-12','mincook-blog-7','chuchu-tNGU20kDa0E','chuchu-CX2HKXREWoc','chuchu-w9PHrswh9jg','chuchu-NPyg88Oc2kY','chuchu-Cv7TrW4fna0','chuchu-UkwO0ew0CwQ','chuchu-462gCPfAR_Q','chuchu-NWaCC-3WCas','chuchu-XHd4GMP2Az0','chuchu-21YJg2YIrV0','mincook-blog-698','mincook-blog-31','chuchu-rLEyOHvGb1Y','paik-eIo2BaE6LxI','chuchu-IxXeEFTf0ZQ'],
 delivery:['paik-8uwmFQH614M','caden-XyKLtcJt-Uw','mincook-blog-695','mincook-blog-17','mincook-blog-698','mincook-blog-31','chuchu-rLEyOHvGb1Y','mincook-blog-79','paik-eIo2BaE6LxI','chuchu-IxXeEFTf0ZQ','paik--yCwkUS0ECE','paik-py6778lywEg','paik-wM9hbmwCpdc','paik-t4Es8mwdYlE','paik-HChukhwE1do','paik-2HZO-YNHFPk','caden-3SlGinJp_Kc','eonam-y0Nm-jXZYzQ','eonam-XnEANwySB6w','eonam-kdhAx2GrZcQ','mincook-blog-528','mincook-blog-389','mincook-blog-237','mincook-blog-234','mincook-blog-100','mincook-blog-72'],
 special:['paik-7cCAlN06WPc','mincook-blog-612','paik-JxWbJX-UNwY','paik-ohihzV6Z85k','paik-GsnwEVsotdU','paik-OgMi1KTPzJY','caden-zoqdukpn6IE','caden-PyCFeiM3ikk','caden-rnj5L0xTYEU','mincook-blog-766','mincook-blog-736','mincook-blog-551','mincook-blog-523','mincook-blog-503','mincook-blog-497','mincook-blog-443','mincook-blog-222'],
 light:['chuchu-NWaCC-3WCas','chuchu-XHd4GMP2Az0','chuchu-21YJg2YIrV0','moony-ALeW6Kk6M0c','moony-Gja3ptBJY5E','moony-FBcTIeEJw7Q','moony-2uo450zVAIY','moony-9V5Mo_OaSBg','moony-fVTnNxSBjxY']
};
const entries=new Map();
for(const [theme,ids]of Object.entries(groups))for(const id of ids){const r=recipes.find(r=>r.id===id);if(!r||!isOfferedRecipe(r))throw Error(`공개 원문 메뉴 확인 필요: ${id}`);if(!entries.has(id))entries.set(id,{recipeId:id,name:r.name,themes:[]});entries.get(id).themes.push(theme);}
const catalog={reviewedOn:'2026-12-02',note:'메뉴명·등록 재료표를 검토한 초기 편집 테마. 중복 테마 허용. 영양·건강 등급이 아니며 미분류 메뉴는 전체에서만 표시.',entries:[...entries.values()]};
applyRecipeThemes(recipes,catalog);
await writeFile('data/recipe-themes.json',JSON.stringify(catalog,null,2)+'\n');
console.log(JSON.stringify({reviewed:entries.size,perTheme:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length]))}));
