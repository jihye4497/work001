import test from 'node:test';
import assert from 'node:assert/strict';
import {browseMenus,searchMenus,recommend,MODES} from '../js/recommendations.js';

const recipe=(id,name,themes=[],extra={})=>({
  id,name,themes,baseServings:2,ingredients:[],
  sourceName:'요리 채널',sourceUrl:'https://www.youtube.com/watch?v=abcdefghijk',...extra
});
const recipes=[
  recipe('z','수육 & 무김치',['home','special'],{foodCategories:['메인요리']}),
  recipe('same-b','김치찌개',['home'],{foodCategories:['국·찌개']}),
  recipe('archived-tefal','가 김치찌개',['home'],{sourceName:'테팔 레시피북'}),
  recipe('same-a','김치찌개',['delivery'],{foodCategories:['국·찌개']}),
  recipe('untagged','달걀 요리',[],{foodCategories:['반찬']}),
  recipe('light','두부 샐러드',['light']),
  recipe('mfds-cookrcp01-1','가 두부 요리',['light']),
  recipe('archived-mfds','가 김치국',['home'],{sourceName:'식품의약품안전처'})
];
const ids=items=>items.map(item=>item.id);

test('입력 없이 전체 공개 메뉴를 이름·ID 순서로 둘러보고 원본 배열은 보존한다',()=>{
  const before=structuredClone(recipes);
  const result=browseMenus(recipes);
  assert.deepEqual(ids(result),['same-a','same-b','untagged','light','z']);
  assert.deepEqual(ids(browseMenus(recipes,' \n ')),ids(result));
  assert.deepEqual(recipes,before);
  assert.notEqual(result,recipes);
  assert.equal(result.at(-1),recipes[0]);
});

test('선택한 테마만 적용하고 전체에서는 미분류 메뉴도 유지한다',()=>{
  assert.deepEqual(ids(browseMenus(recipes,'','home')),['same-b','z']);
  assert.deepEqual(ids(browseMenus(recipes,'','special')),['z']);
  assert.deepEqual(ids(browseMenus(recipes,'','light')),['light']);
  for(const theme of ['','all','unknown'])assert.deepEqual(browseMenus(recipes,'',theme),browseMenus(recipes));
  assert.deepEqual(ids(browseMenus(recipes,'김치','home')),['same-b','z']);
  assert.deepEqual(browseMenus(recipes,'김치','light'),[]);
});

test('이름 검색은 기존의 띄어쓰기·기호·연결어 정규화와 정렬을 그대로 사용한다',()=>{
  for(const query of ['수육무김치','수육 와 무김치','수육과무김치','수육＆무김치']){
    assert.deepEqual(ids(browseMenus(recipes,query)),['z']);
    assert.deepEqual(browseMenus(recipes,query),searchMenus(recipes,query));
  }
  assert.deepEqual(browseMenus(recipes,'김치'),searchMenus(recipes,'김치'));
  assert.deepEqual(browseMenus(recipes,'없는 메뉴'),[]);
  assert.deepEqual(browseMenus(recipes,'&'),searchMenus(recipes,'&'));
  assert.deepEqual(searchMenus(recipes,''),[]);
  assert.deepEqual(searchMenus(recipes,'  '),[]);
});

test('추천할 재료가 없거나 이미 담았거나 추천에서 제외한 메뉴도 둘러보기에는 남는다',()=>{
  const ingredients=[{id:'potato',name:'감자',aliases:[],isSeasoning:false}];
  const catalog=Array.from({length:12},(_,i)=>recipe('browse-'+i,'감자 요리 '+String(i).padStart(2,'0'),['home'],{
    foodCategories:[i%2?'반찬':'메인요리'],ingredients:[{ingredientId:'potato',amount:100,unit:'g',note:null}]
  }));
  const draft={selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:'browse-0',times:1}],selectedFoodCategories:['국·찌개'],selectedTheme:'home'};
  for(const mode of MODES)assert.deepEqual(recommend(ingredients,catalog,{...draft,activeRecommendationMode:mode},['browse-1']),[]);
  const result=browseMenus(catalog,'','home');
  assert.equal(result.length,12);
  assert.equal(result[0].id,'browse-0');
  assert.equal(result[1].id,'browse-1');
  assert.deepEqual(draft.selectedRecipes,[{recipeId:'browse-0',times:1}]);
});
