// Minimal DOM test double exercises app event wiring; it does not verify rendering.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {isOfferedRecipe} from '../js/catalog-exclusions.js';
import {RECIPE_THEMES} from '../js/recipe-themes.js';
class Element {
  constructor(tag='div') { this.tagName=tag;this.childNodes=[];this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.checked=false;this.name='';this.type='';this.value='';this.className='';this.open=false;this.scrollLeft=0;this.dataset={}; }
  append(...nodes) { for(const node of nodes){node.parent=this;this.childNodes.push(node);} }
  replaceChildren(...nodes) { this.childNodes=[];this.append(...nodes); }
  setAttribute(k,v) { this.attrs[k]=String(v);if(k==='id')this.id=v;if(k==='class')this.className=v; }
  removeAttribute(k){delete this.attrs[k];}
  getAttribute(k) {return this.attrs[k];}
  addEventListener(k,fn) {(this.events[k] ||= []).push(fn);}
  async fire(k,event={}) {for(const fn of this.events[k]||[])await fn({target:this,preventDefault(){},...event});}
  async click(){if(!this.disabled)await this.fire('click');}
  focus(){document.activeElement=this;}
  select(){this.selected=true;}
  scrollIntoView(options){this.scrollOptions=options;}
  remove(){if(this.parent)this.parent.childNodes=this.parent.childNodes.filter(x=>x!==this);}
  showModal(){this.open=true;}
  close(){this.open=false;void this.fire('close');}
  get children(){return this.childNodes;}
  contains(node){return this===node||this.childNodes.some(child=>child.contains(node));}
  get textContent(){return this.text??this.childNodes.map(x=>x.textContent).join('');}
  set textContent(v){this.text=String(v);this.childNodes=[];}
}
const all=node=>[node,...node.childNodes.flatMap(all)];
const find=(node,predicate)=>all(node).find(predicate);
const button=(node,text)=>find(node,x=>x.tagName==='button'&&x.textContent===text);
const menuCards=()=>document.getElementById('menu-results').children.find(node=>node.className==='card-grid')?.children||[];
const menuAddButton=card=>find(card,node=>node.tagName==='button'&&node.attrs['aria-label']?.endsWith(' 담기'));
const menuCardByName=name=>menuCards().find(card=>find(card,node=>node.tagName==='h3'&&node.textContent===name));
const searchMenus=async query=>{
 const input=document.getElementById('menu-search');input.value=query;await input.fire('input');return input;
};
const themeValue=()=>find(document.getElementById('recipe-theme'),node=>node.className==='recipe-theme-value').textContent;
const themeLabel=value=>value==='all'?'전체':RECIPE_THEMES.find(theme=>theme.id===value).label;
const chooseTheme=async value=>{
 const trigger=document.getElementById('recipe-theme');
 if(trigger.attrs['aria-expanded']!=='true')await trigger.click();
 const option=document.getElementById(`recipe-theme-option-${value}`);assert.ok(option,value);await option.click();
 return document.getElementById('recipe-theme');
};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const withMaterialMeasurement=async run=>{
 const descriptors=Object.fromEntries(['clientWidth','scrollWidth'].map(key=>[key,Object.getOwnPropertyDescriptor(Element.prototype,key)]));
 const previousObserver=globalThis.ResizeObserver,observers=[],widths={owned:120,buy:208};
 Object.defineProperty(Element.prototype,'clientWidth',{configurable:true,get(){
  if(this.className!=='recipe-material-names')return 0;
  const kind=this.id.endsWith('-owned')?'owned':'buy';
  const more=this.parent?.children.find(node=>node.className.split(' ').includes('recipe-material-more'));
  return Math.max(0,widths[kind]-(more&&!more.hidden?56:0));
 }});
 Object.defineProperty(Element.prototype,'scrollWidth',{configurable:true,get(){return this.className==='recipe-material-names'?[...this.textContent].length*8:0;}});
 globalThis.ResizeObserver=class {
  constructor(callback){this.callback=callback;this.rows=new Set();observers.push(this);}
  observe(row){this.rows.add(row);}
  disconnect(){this.rows.clear();}
 };
 try {await run({widths,resize:async()=>{for(const observer of observers)if(observer.rows.size)observer.callback([...observer.rows].map(target=>({target})));await settle();}});}
 finally {
  for(const [key,descriptor] of Object.entries(descriptors))if(descriptor)Object.defineProperty(Element.prototype,key,descriptor);else delete Element.prototype[key];
  if(previousObserver===undefined)delete globalThis.ResizeObserver;else globalThis.ResizeObserver=previousObserver;
 }
};
const load=async (page,excludedIds=[],overrides={})=>{
  globalThis.Node=Element;
  const body=new Element('body');body.dataset.page=page;
  for(const id of ['app','warnings','live']){const node=new Element();node.id=id;body.append(node);}
  const setting=new Element('a');setting.attrs['data-settings']='';body.append(setting);
  globalThis.document={body,addEventListener:(name,fn)=>body.addEventListener(name,fn),createElement:tag=>new Element(tag),createTextNode:text=>{const n=new Element('#text');n.textContent=text;return n;},getElementById:id=>find(body,x=>x.id===id),querySelector:selector=>selector.startsWith('#')?find(body,x=>x.id===selector.slice(1)):find(body,x=>x.className.split(' ').includes(selector.slice(1))),querySelectorAll:()=>[setting]};
  const saved=new Map([['jmd_settings_v1',JSON.stringify({'기본 식사 인원':2,'기본 추천 방식':'재료 최대 활용형'})],['jmd_draft_v1',JSON.stringify({schemaVersion:1,selectedIngredientIds:['onion'],selectedRecipes:[],activeRecommendationMode:'재료 최대 활용형',checkedIngredientIds:[]})]]);
  if(overrides.people)saved.set('jmd_settings_v1',JSON.stringify({'기본 식사 인원':overrides.people,'기본 추천 방식':'추가 구매 최소'}));
  if(overrides.unconfigured)saved.delete('jmd_settings_v1');
  if(overrides.draft)saved.set('jmd_draft_v1',JSON.stringify(overrides.draft));
  saved.set('jmd_recipe_preferences_v1',JSON.stringify({schemaVersion:1,excludedRecipeIds:excludedIds,pantryIngredientIds:overrides.pantry||[]}));
  globalThis.window={localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}};
  globalThis.location={pathname:`/${page}.html`,hash:overrides.hash||'',search:overrides.search||'',protocol:'http:',href:`http://localhost/${page}.html`,assign(href){this.assigned=href;}};
  globalThis.history={replaceState(){}};
  // app.js derives its data URLs from import.meta.url (file: in this test).
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
  await import(`../js/app.js?flow=${page}-${Math.random()}`);
  const app=find(body,node=>node.id==='app');
  const ready=()=>page==='settings'
    ? Boolean(find(app,node=>node.className.split(' ').includes('settings-form')))
    : app.attrs['aria-busy']==='false'&&Boolean(find(app,node=>node.id===({home:'home-start',ingredients:'ingredient-source-panel',recipes:'recommendations-panel','shopping-list':'reset-draft'})[page]));
  const deadline=performance.now()+5000;
  while(!ready()){
    if(app.attrs['aria-busy']==='false'||performance.now()>=deadline)assert.fail(`${page} 화면이 준비되지 않았어요: ${app.textContent.slice(0,200)}`);
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  return {body,saved};
};

test('수육과 무김치 수량 버튼은 독립 계산·0회 제외·새로고침 복원을 지원',async()=>{
 const id='mincook-blog-91';
 const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:id,times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 let {body,saved}=await load('shopping-list',[],{draft});
 const mixed=find(body,n=>n.className==='selected-item selected-composite');
 assert.ok(mixed);
 const basis=all(mixed).filter(n=>n.className==='muted selected-basis');
 assert.deepEqual(basis.map(n=>n.textContent),['수육 2인분(추정)','무김치 1회 제조량']);
 assert.equal(all(mixed).filter(n=>n.className==='component-control').length,2);
 await document.getElementById(`batch-plus-${id}-radish-kimchi`).click();
 let selection=JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0];
 assert.equal(selection.servings,2);assert.equal(selection.componentBatches['radish-kimchi'],2);
 await document.getElementById(`plus-${id}`).click();
 selection=JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0];
 assert.equal(selection.servings,3);assert.equal(selection.componentBatches['radish-kimchi'],2);
 await document.getElementById(`batch-minus-${id}-radish-kimchi`).click();
 await document.getElementById(`batch-minus-${id}-radish-kimchi`).click();
 assert.equal(document.getElementById(`batch-minus-${id}-radish-kimchi`).disabled,true);
 const nextDraft=JSON.parse(saved.get('jmd_draft_v1'));
 assert.equal(nextDraft.selectedRecipes[0].componentBatches['radish-kimchi'],0);
 assert.equal(nextDraft.selectedRecipes.length,1);
 ({body,saved}=await load('shopping-list',[],{draft:nextDraft}));
 assert.equal(document.getElementById(`batch-minus-${id}-radish-kimchi`).disabled,true);
 assert.match(body.textContent,/수육 2인분/);
});

test('장보기 총량은 소수1자리 올림·상세 사용량은2자리 표시',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:'mincook-blog-578',times:1,servings:3}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 const {body}=await load('shopping-list',[],{draft});
 const garlic=find(body,n=>n.className==='ingredient-name'&&n.textContent.startsWith('다진 마늘'));assert.ok(garlic);
 const detail=garlic.parent;assert.match(detail.textContent,/0.4숟가락/);
 await detail.click();assert.equal(document.getElementById(detail.id).attrs['aria-expanded'],'true');
 assert.ok(find(body,n=>n.className==='use-detail'&&n.textContent==='· 0.38숟가락'));
});

test('감동란은 제조횟수로 담고 증감·삭제 취소·재방문 후 유지',async()=>{
 const id='moony-UOWYEGyvVs0';
 const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:id,times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 let {body,saved}=await load('shopping-list',[],{draft});
 assert.match(body.textContent,/1회 제조량 · 달걀 6개/);
 assert.equal(find(body,n=>n.className==='times-value').textContent,'1회');
 await document.getElementById(`plus-${id}`).click();
 assert.equal(find(body,n=>n.className==='times-value').textContent,'2회');
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0].batchCount,2);
 const next=JSON.parse(saved.get('jmd_draft_v1'));
 ({body,saved}=await load('shopping-list',[],{draft:next,people:4}));
 assert.equal(find(body,n=>n.className==='times-value').textContent,'2회');
 await document.getElementById(`minus-${id}`).click();
 await document.getElementById(`minus-${id}`).click();
 assert.equal(document.getElementById('remove-menu-title').textContent,'메뉴를 삭제할까요?');
 await button(find(body,n=>n.tagName==='dialog'),'취소').click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);
});

test('수박청·에이드 횟수 분리와 에이드 제외·복원·모두 제외 시 삭제 확인',async()=>{
 const id='mincook-blog-601';
 const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:id,times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 let {body,saved}=await load('shopping-list',[],{draft});
 assert.match(body.textContent,/수박청 & 수박에이드/);
 assert.match(body.textContent,/수박에이드 수량 미기재/);
 assert.ok(find(body,n=>n.className==='ingredient-name'&&n.textContent==='탄산수'));
 await document.getElementById(`batch-minus-${id}-ade`).click();
 assert.ok(!find(body,n=>n.className==='ingredient-name'&&n.textContent==='탄산수'));
 let next=JSON.parse(saved.get('jmd_draft_v1'));
 assert.equal(next.selectedRecipes[0].componentBatches.ade,0);
 ({body,saved}=await load('shopping-list',[],{draft:next}));
 assert.equal(document.getElementById(`batch-minus-${id}-ade`).disabled,true);
 await document.getElementById(`batch-minus-${id}-syrup`).click();
 assert.ok(document.getElementById('remove-menu-title'));
 await button(find(body,n=>n.tagName==='dialog'),'취소').click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);
 await document.getElementById(`batch-plus-${id}-ade`).click();
 assert.ok(find(body,n=>n.className==='ingredient-name'&&n.textContent==='탄산수'));
 await document.getElementById(`batch-minus-${id}-ade`).click();
 await document.getElementById(`batch-minus-${id}-syrup`).click();
 await button(find(body,n=>n.tagName==='dialog'),'메뉴 삭제').click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,0);
});

test('간장양념장은25인분 대신1회 제조와5반찬을 각각 조절·복원',async()=>{
 const id='mincook-blog-623';
 const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:id,times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 let {body,saved}=await load('shopping-list',[],{draft});
 const entry=find(body,n=>n.className==='selected-item selected-composite');
 assert.equal(entry.children[0].className,'selected-item-heading');
 assert.equal(entry.children[1].attrs.style,'grid-row: 2 / span 6');
 assert.equal(all(entry).filter(n=>n.className==='component-control').length,6);
 assert.match(entry.textContent,/간장양념장 1회 제조량/);
 assert.ok(!entry.textContent.includes('25인분'));
 assert.ok(find(body,n=>n.className==='use-name'&&n.textContent.endsWith(' · 깻잎찌')));
 await document.getElementById(`batch-minus-${id}-perilla`).click();
 assert.ok(!find(body,n=>n.className==='use-name'&&n.textContent.endsWith(' · 깻잎찌')));
 assert.ok(find(body,n=>n.className==='use-name'&&n.textContent.endsWith(' · 연두부양념장')));
 await document.getElementById(`batch-plus-${id}-fishcake`).click();
 const next=JSON.parse(saved.get('jmd_draft_v1'));
 assert.equal(next.selectedRecipes[0].componentBatches.perilla,0);
 assert.equal(next.selectedRecipes[0].componentBatches.fishcake,2);
 ({body,saved}=await load('shopping-list',[],{draft:next}));
 assert.equal(document.getElementById(`batch-minus-${id}-perilla`).disabled,true);
 assert.ok(find(body,n=>n.className==='use-detail'&&n.textContent.includes('사용자 확인: 약간')));
 await document.getElementById(`batch-plus-${id}-perilla`).click();
 assert.ok(find(body,n=>n.className==='use-name'&&n.textContent.endsWith(' · 깻잎찌')));
});

test('나머지3개 복합메뉴도 활용요리0회 제외와 저장복원을 지원',async()=>{
 for(const [article,count,last,name] of [[728,3,'rice','비빔밥'],[625,3,'sandwich','샌드위치'],[598,2,'pasta','샐러드파스타']]){
  const id=`mincook-blog-${article}`;
  const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:id,times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
  let {body,saved}=await load('shopping-list',[],{draft});
  const entry=find(body,n=>n.className==='selected-item selected-composite');
  assert.equal(entry.children[0].className,'selected-item-heading');
  assert.equal(entry.children[1].attrs.style,`grid-row: 2 / span ${count}`);
  assert.equal(all(entry).filter(n=>n.className==='component-control').length,count);
  assert.ok(find(body,n=>n.className==='use-name'&&n.textContent.endsWith(` · ${name}`)));
  await document.getElementById(`batch-minus-${id}-${last}`).click();
  assert.ok(!find(body,n=>n.className==='use-name'&&n.textContent.endsWith(` · ${name}`)));
  const next=JSON.parse(saved.get('jmd_draft_v1'));
  assert.equal(next.selectedRecipes.length,1);assert.equal(next.selectedRecipes[0].componentBatches[last],0);
  ({body,saved}=await load('shopping-list',[],{draft:next}));
  assert.equal(document.getElementById(`batch-minus-${id}-${last}`).disabled,true);
  await document.getElementById(`batch-plus-${id}-${last}`).click();
  assert.ok(find(body,n=>n.className==='use-name'&&n.textContent.endsWith(` · ${name}`)));
 }
});

test('재료 정보는 하나만 열고 내부 클릭 유지·바깥 클릭·닫기·Esc를 처리',async()=>{
 const {body,saved}=await load('recipes');
 const infos=all(body).filter(n=>n.className==='recipe-options');assert.ok(infos.length>=2);
 const [first,second]=infos;const summary=first.children[0],other=second.children[0];
 const before=[...saved];
 await summary.click();assert.equal(first.open,true);assert.equal(summary.attrs['aria-expanded'],'true');
 await body.fire('click',{target:find(first,n=>n.tagName==='dd')});assert.equal(first.open,true);
 await other.click();assert.equal(first.open,false);assert.equal(second.open,true);
 await button(second,'×').click();assert.equal(second.open,false);assert.equal(document.activeElement,other);
 await summary.click();await body.fire('click',{target:body});assert.equal(first.open,false);
 await summary.click();await body.fire('keydown',{key:'Escape'});assert.equal(first.open,false);assert.equal(document.activeElement,summary);
 await summary.click();await searchMenus('김치');assert.equal(first.open,false);
 const after=new Map(saved);const original=new Map(before);
 assert.equal(after.get('jmd_recipe_preferences_v1'),original.get('jmd_recipe_preferences_v1'));
 assert.deepEqual(JSON.parse(after.get('jmd_draft_v1')).selectedRecipes,JSON.parse(original.get('jmd_draft_v1')).selectedRecipes);
});

test('측정 없는 카드도 전체 재료를 보존하며 보유·구매 구분과 양념·물 정책을 유지한다',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:['kimchi'],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:[],checkedIngredientIds:[]};
 const {saved}=await load('recipes',[],{draft,pantry:['green-onion','minced-garlic']});
 await searchMenus('돼지고기 김치찌개');
 const card=menuCardByName('돼지고기 김치찌개');assert.ok(card);
 const inline=find(card,node=>node.tagName==='dl'&&node.className==='recipe-card-inline-materials');assert.ok(inline);
 const owned=find(inline,node=>node.className.split(' ').includes('recipe-material-owned'));
 const buying=find(inline,node=>node.className.split(' ').includes('recipe-material-buy'));
 assert.ok(owned);assert.ok(buying);
 assert.equal(find(owned,node=>node.tagName==='dt').textContent,'우리 집 재료');
 assert.equal(find(buying,node=>node.tagName==='dt').textContent,'새로 살 재료');
 const ownedValues=find(owned,node=>node.className==='recipe-material-names');
 const buyValues=find(buying,node=>node.className==='recipe-material-names');
 const more=find(buying,node=>node.className.split(' ').includes('recipe-material-more'));
 assert.ok(more);assert.equal(more.hidden,true);assert.equal(more.attrs['aria-expanded'],'false');
 assert.equal(more.attrs['aria-controls'],'card-materials-paik-qWbHSOplcvY-buy');
 assert.equal(find(owned,node=>node.className.split(' ').includes('recipe-material-more')).hidden,true);
 const before=[...saved];
 const ownedNames=ownedValues.textContent,buyNames=buyValues.textContent;
 const names=text=>text.split(/\s+·\s+|,\s+/).sort();
 assert.equal(ownedNames,'대파');
 assert.deepEqual(names(buyNames),['청양고추','돼지고기(목살)','김치','고운 고춧가루','국간장','굵은 고춧가루','새우젓'].sort());
 assert.ok(!inline.textContent.includes('다진 마늘'));
 assert.ok(!names(buyNames).some(name=>['물','생수'].includes(name)));
 const popup=find(card,node=>node.className==='recipe-materials');assert.ok(popup);
 assert.deepEqual(all(popup).filter(node=>node.tagName==='dd').map(node=>names(node.textContent)),[names(ownedNames),names(buyNames)]);
 assert.deepEqual([...saved],before);
});

test('한 줄 너비에 맞춘 재료 수·독립 펼침·폭 변경·빈 재료와 긴 첫 재료를 처리한다',async()=>withMaterialMeasurement(async({widths,resize})=>{
 const id='paik-gJDxWPoMHgo',name='팟타이';
 const {saved}=await load('recipes',[],{pantry:['onion','garlic','hot-pepper','egg']});
 await searchMenus(name);
 const targetCard=()=>menuCards().find(card=>find(card,node=>node.className==='recipe-source'&&node.attrs.href?.includes('gJDxWPoMHgo')));
 const card=targetCard();assert.ok(card);
 const row=kind=>find(card,node=>node.className.split(' ').includes(`recipe-material-${kind}`));
 const values=kind=>document.getElementById(`card-materials-${id}-${kind}`);
 const more=kind=>find(row(kind),node=>node.className.split(' ').includes('recipe-material-more'));
 const owned=more('owned'),buy=more('buy');assert.ok(owned);assert.ok(buy);
 assert.equal(owned.hidden,false);assert.equal(buy.hidden,false);
 assert.equal(values('owned').textContent.split(' · ').length,2);assert.equal(values('buy').textContent.split(' · ').length,4);
 assert.equal(owned.textContent,'+2종');assert.equal(buy.textContent,'+8종');
 assert.equal(owned.attrs['aria-controls'],values('owned').id);assert.equal(buy.attrs['aria-controls'],values('buy').id);
 assert.equal(owned.attrs['aria-label'],`${name} 우리 집 재료 모두 보기`);assert.equal(buy.attrs['aria-label'],`${name} 새로 살 재료 모두 보기`);
 const initialOwned=values('owned').textContent,initialBuy=values('buy').textContent,before=[...saved];
 await owned.click();assert.equal(values('owned').textContent.split(' · ').length,4);assert.equal(values('buy').textContent,initialBuy);
 assert.equal(owned.attrs['aria-expanded'],'true');assert.equal(owned.attrs['aria-label'],`${name} 우리 집 재료 접기`);assert.equal(buy.attrs['aria-expanded'],'false');
 await buy.click();assert.equal(values('buy').textContent.split(' · ').length,12);assert.equal(owned.attrs['aria-expanded'],'true');
 await owned.click();assert.equal(values('owned').textContent,initialOwned);assert.equal(buy.attrs['aria-expanded'],'true');
 widths.buy=100;await resize();assert.equal(values('buy').textContent.split(' · ').length,12);assert.equal(buy.attrs['aria-expanded'],'true');
 await buy.click();assert.equal(values('buy').textContent.split(' · ').length,1);assert.equal(buy.attrs['aria-expanded'],'false');assert.equal(buy.textContent,'+11종');
 widths.owned=1000;widths.buy=1000;await resize();
 assert.equal(values('owned').textContent.split(' · ').length,4);assert.equal(values('buy').textContent.split(' · ').length,12);assert.equal(owned.hidden,true);assert.equal(buy.hidden,true);
 widths.owned=10;await resize();assert.equal(values('owned').textContent,'마늘');assert.equal(values('owned').attrs['data-wrap-first'],'true');assert.equal(owned.hidden,false);
 assert.deepEqual([...saved],before);
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8')).find(recipe=>recipe.id===id);
 await load('recipes',[],{pantry:raw.ingredients.map(ingredient=>ingredient.ingredientId)});await searchMenus(name);
 const allOwned=targetCard();assert.ok(allOwned);
 const emptyBuy=find(allOwned,node=>node.className.split(' ').includes('recipe-material-buy'));
 assert.equal(find(emptyBuy,node=>node.className==='recipe-material-names').textContent,'없음');
 assert.equal(find(emptyBuy,node=>node.className.split(' ').includes('recipe-material-more')).hidden,true);
}));

test('복합 메뉴 정보는 재료와 독립적으로 펼치며 담기 취소·확인·추천 제외에도 기존 선택을 보존한다',async()=>withMaterialMeasurement(async()=>{
 const id='mincook-blog-91',name='수육 & 무김치';
 const draft={schemaVersion:1,selectedIngredientIds:['kimchi'],activeInterestIds:[],selectedRecipes:[{recipeId:'paik-qWbHSOplcvY',times:1,servings:3}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:['kimchi']};
 const {saved}=await load('recipes',[],{draft});await searchMenus(name);
 const card=menuCardByName(name);assert.ok(card);
 const meta=find(card,node=>node.className==='recipe-mobile-meta');assert.ok(meta);
 const info=find(meta,node=>node.className.split(' ').includes('recipe-note-toggle'));
 const note=document.getElementById(`card-note-${id}`);assert.ok(note);assert.equal(note.hidden,true);
 assert.equal(info.attrs['aria-controls'],note.id);assert.equal(info.attrs['aria-expanded'],'false');assert.equal(info.textContent,'+정보');
 assert.match(find(meta,node=>node.tagName==='p').textContent,/수육.*외 1가지/);
 assert.match(note.textContent,/수육 2인분\(추정\)/);assert.match(note.textContent,/무김치 1회 제조량/);
 assert.match(note.textContent,/무김치가 필요 없으면 0회로 바꿀 수 있어요/);
 const buying=find(card,node=>node.className.split(' ').includes('recipe-material-buy'));
 const values=find(buying,node=>node.className==='recipe-material-names');
 const more=find(buying,node=>node.className.split(' ').includes('recipe-material-more'));assert.ok(more);
 const collapsed=values.textContent,before=[...saved],original=JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0];
 await info.click();assert.equal(note.hidden,false);assert.equal(info.attrs['aria-expanded'],'true');assert.equal(info.textContent,'−정보');assert.equal(values.textContent,collapsed);assert.equal(more.attrs['aria-expanded'],'false');
 await more.click();assert.equal(note.hidden,false);assert.equal(info.attrs['aria-expanded'],'true');assert.equal(more.attrs['aria-expanded'],'true');
 const expanded=values.textContent;
 await info.click();assert.equal(note.hidden,true);assert.equal(info.attrs['aria-expanded'],'false');assert.equal(info.textContent,'+정보');assert.equal(values.textContent,expanded);assert.equal(more.attrs['aria-expanded'],'true');
 await info.click();assert.deepEqual([...saved],before);
 const add=menuAddButton(card);add.focus();await add.click();await document.getElementById('cancel-add-menu').click();
 assert.deepEqual([...saved],before);assert.equal(note.hidden,false);assert.equal(document.activeElement,add);
 await add.click();await document.getElementById('confirm-add-menu').click();
 const added=JSON.parse(saved.get('jmd_draft_v1'));
 assert.equal(added.selectedRecipes.length,2);assert.deepEqual(added.selectedRecipes.find(recipe=>recipe.recipeId===original.recipeId),original);
 assert.equal(added.selectedRecipes.find(recipe=>recipe.recipeId===id).servings,2);
 const current=menuCardByName(name);assert.ok(current);
 await find(current,node=>node.className.split(' ').includes('recipe-note-toggle')).click();
 const beforeExclude=saved.get('jmd_draft_v1');
 await find(current,node=>node.className.split(' ').includes('recipe-exclude-quick')).click();
 assert.equal(document.getElementById('recipe-exclusion-notice').open,true);await document.getElementById('confirm-recipe-exclusion').click();
 assert.equal(saved.get('jmd_draft_v1'),beforeExclude);
 assert.ok(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds.includes(id));
 await searchMenus('돼지고기 김치찌개');
 const simple=menuCardByName('돼지고기 김치찌개');assert.ok(simple);
 assert.equal(find(simple,node=>node.className==='recipe-mobile-meta'),undefined);
 assert.equal(find(simple,node=>node.className.split(' ').includes('recipe-note-toggle')),undefined);
}));

test('빠른 추천 제외는 취소·Esc·바깥 클릭에서 보존하고 확인 후에만 제외를 저장한다',async()=>{
 const recipeId='paik-qWbHSOplcvY',name='돼지고기 김치찌개';
 const draft={schemaVersion:1,selectedIngredientIds:['kimchi'],activeInterestIds:['kimchi'],selectedRecipes:[{recipeId:'mincook-blog-91',times:1,servings:3,componentBatches:{'radish-kimchi':2}}],activeRecommendationMode:'추가 구매 최소',selectedFoodCategories:['국·찌개'],selectedTheme:'korean',checkedIngredientIds:['kimchi']};
 const {saved}=await load('recipes',[],{draft,pantry:['green-onion','minced-garlic']});
 await searchMenus(name);
 const card=menuCardByName(name);assert.ok(card);
 const quick=find(card,node=>node.className.split(' ').includes('recipe-exclude-quick'));assert.ok(quick);
 assert.equal(quick.textContent,'⊘');assert.equal(quick.attrs['aria-label'],`${name} 앞으로 추천에서 제외`);
 const before=saved.get('jmd_draft_v1'),preferences=JSON.parse(saved.get('jmd_recipe_preferences_v1')),unchanged=[...saved];
 quick.focus();
 await quick.click();
 let dialog=document.getElementById('recipe-exclusion-notice');assert.equal(dialog.open,true);
 assert.equal(document.getElementById('recipe-exclusion-title').textContent,'앞으로 추천에서 제외할까요?');
 assert.equal(document.getElementById('recipe-exclusion-message').textContent,'설정의 ‘제외한 메뉴 관리’에서 변경할 수 있어요.');
 assert.deepEqual([...saved],unchanged);
 await document.getElementById('cancel-recipe-exclusion').click();
 assert.equal(document.getElementById('recipe-exclusion-notice'),undefined);assert.deepEqual([...saved],unchanged);assert.equal(document.activeElement,quick);
 await quick.click();dialog=document.getElementById('recipe-exclusion-notice');await dialog.fire('cancel');
 assert.equal(document.getElementById('recipe-exclusion-notice'),undefined);assert.deepEqual([...saved],unchanged);assert.equal(document.activeElement,quick);
 await quick.click();dialog=document.getElementById('recipe-exclusion-notice');await dialog.fire('keydown',{key:'Escape'});
 assert.equal(document.getElementById('recipe-exclusion-notice'),undefined);assert.deepEqual([...saved],unchanged);assert.equal(document.activeElement,quick);
 await quick.click();dialog=document.getElementById('recipe-exclusion-notice');
 await dialog.fire('click',{target:document.getElementById('recipe-exclusion-message')});assert.equal(dialog.open,true);
 await dialog.fire('click',{target:dialog});
 assert.equal(document.getElementById('recipe-exclusion-notice'),undefined);assert.deepEqual([...saved],unchanged);assert.equal(document.activeElement,quick);
 await quick.click();assert.deepEqual([...saved],unchanged);
 await document.getElementById('confirm-recipe-exclusion').click();
 assert.equal(document.getElementById('recipe-exclusion-notice'),undefined);
 assert.deepEqual(JSON.parse(saved.get('jmd_recipe_preferences_v1')),{...preferences,excludedRecipeIds:[recipeId]});
 assert.equal(saved.get('jmd_draft_v1'),before);
 assert.equal(document.getElementById('menu-search').value,name);
 assert.equal(document.activeElement,document.getElementById('results-title'));
 assert.ok(menuCardByName(name),'전체 이름 검색에는 제외한 메뉴도 유지');
 assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes,JSON.parse(before).selectedRecipes);
});

test('재료 줄이 있는 카드의 단일 담기 버튼은 취소 시 보존하고 확인 시 한 번만 담는다',async()=>{
 const recipeId='paik-qWbHSOplcvY',name='돼지고기 김치찌개';
 const draft={schemaVersion:1,selectedIngredientIds:['kimchi'],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:[],checkedIngredientIds:[]};
 const {saved}=await load('recipes',[],{draft,pantry:['green-onion','minced-garlic']});
 await searchMenus(name);
 const card=menuCardByName(name);assert.ok(card);
 assert.ok(find(card,node=>node.className==='recipe-card-inline-materials'));
 const choices=all(card).filter(node=>node.tagName==='button'&&node.attrs['aria-label']===`${name} 담기`);
 assert.equal(choices.length,1);const choice=choices[0];choice.focus();
 const before=saved.get('jmd_draft_v1'),preferences=saved.get('jmd_recipe_preferences_v1');
 await choice.click();assert.equal(document.getElementById('add-menu-dialog').open,true);
 assert.equal(saved.get('jmd_draft_v1'),before);
 await document.getElementById('cancel-add-menu').click();
 assert.equal(document.getElementById('add-menu-dialog'),undefined);assert.equal(saved.get('jmd_draft_v1'),before);assert.equal(document.activeElement,choice);
 await choice.click();await document.getElementById('confirm-add-menu').click();
 const next=JSON.parse(saved.get('jmd_draft_v1'));
 assert.equal(next.selectedRecipes.length,1);assert.equal(next.selectedRecipes[0].recipeId,recipeId);
 assert.equal(next.selectedRecipes[0].times,1);assert.equal(next.selectedRecipes[0].servings,2);
 assert.ok(next.selectedIngredientIds.includes('kimchi'));assert.equal(saved.get('jmd_recipe_preferences_v1'),preferences);
 const current=menuCardByName(name);assert.ok(current);
 const added=menuAddButton(current);assert.equal(added.textContent,'담김');assert.equal(added.disabled,true);
 assert.equal(document.getElementById('menu-search').value,name);assert.equal(document.activeElement,document.getElementById('results-title'));
});

test('레시피 출처는 유튜브·블로그 확인창에서 취소/확인하고 기존 작업 유지',async()=>{
 const {body,saved}=await load('recipes');
 for(const [query,host,label] of [['김치찌개','youtube.com','유튜브'],['원팬으로 만드는 잡채','tistory.com','블로그']]){
  await searchMenus(query);
  const source=find(body,n=>n.className==='recipe-source'&&n.attrs.href?.includes(host));assert.ok(source,query);
  const before=[...saved];let prevented=false;
  await source.fire('click',{preventDefault(){prevented=true;}});
  assert.ok(prevented);assert.equal(document.getElementById('recipe-source-title').textContent,`${label}에서 원본 레시피를 볼까요?`);
  assert.equal(document.getElementById('recipe-source-description').textContent,'새 창에서 열려요.');
  await document.getElementById('cancel-recipe-source').click();assert.ok(!document.getElementById('recipe-source-dialog'));assert.equal(document.activeElement,source);
  await source.click();const open=document.getElementById('open-recipe-source');
  assert.equal(open.attrs.href,source.attrs.href);assert.equal(open.attrs.target,'_blank');assert.equal(open.attrs.rel,'noopener noreferrer');assert.equal(open.textContent,`${label} 열기`);
  await open.click();await new Promise(resolve=>setTimeout(resolve,0));assert.ok(!document.getElementById('recipe-source-dialog'));assert.deepEqual([...saved],before);
 }
});

test('고기 선택 태그와 자동완성은 통일한 표시명을 사용하며 저장 ID 유지',async()=>{
 const ingredients=JSON.parse(await readFile(new URL('../data/ingredients.json',import.meta.url),'utf8'));
 const breast=ingredients.find(i=>i.name==='닭 가슴살'),duck=ingredients.find(i=>i.name==='오리로스');
 const {body,saved}=await load('ingredients',[],{search:'?tab=pantry',pantry:[breast.id,duck.id]});
 assert.ok(button(body,'닭고기(가슴살) ×'));assert.ok(button(body,'오리고기 ×'));
 assert.ok(JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds.includes(breast.id));
 const input=document.getElementById('pantry-search');input.value='닭고기(가슴살)';await input.fire('input');
 assert.match(document.getElementById('pantry-results').textContent,/닭고기\(가슴살\)/);
});

test('장보기는 물전분을 전분으로 표시하고 멸치육수 대체 준비 안내를 노출',async()=>{
 const recipes=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const r=recipes.find(r=>r.id==='mfds-cookrcp01-1015');
 const {body}=await load('shopping-list',[],{draft:{schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:r.id,times:1,servings:1}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]}});
 assert.match(body.textContent,/국멸치 또는 멸치 육수 코인/);
 assert.match(body.textContent,/제품의 물 용량 기준/);
 assert.match(body.textContent,/전분을 물에 풀어 사용/);
 const names=all(body).filter(n=>n.className==='ingredient-name').map(n=>n.textContent);
 assert.ok(names.some(n=>n==='전분'));assert.ok(!names.some(n=>/^(멸치 육수|물전분)$/.test(n)));
});

test('어종 미기재 안내는 재료 선택 이름에서 빼고 장보기 목록에 표시',async()=>{
 const ingredients=JSON.parse(await readFile(new URL('../data/ingredients.json',import.meta.url),'utf8'));
 const fish=ingredients.find(i=>i.name==='생선살');
 const {body:picker}=await load('ingredients',[],{search:'?tab=pantry',pantry:[fish.id]});
 assert.ok(button(picker,'생선살 ×'));assert.ok(!picker.textContent.includes('어종'));
 const {body}=await load('shopping-list',[],{draft:{schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:'mfds-cookrcp01-538',times:1,servings:1}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]}});
 assert.match(body.textContent,/어종이 원문에 명시되지 않았어요/);
 assert.ok(all(body).some(n=>n.className==='ingredient-name'&&n.textContent==='생선살'));
});

test('추천 화면의 종류 전환·담기·횟수 편집·제외와 실행 취소가 연결됨',async()=>{
  const {body,saved}=await load('recipes');
  assert.ok(find(body,x=>x.className.includes('recipe-card')));
  await document.getElementById('food-1').click();await document.getElementById('food-2').click();
  assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedFoodCategories,['면요리']);
  assert.equal(document.getElementById('food-1').attrs['aria-pressed'],'false');
  assert.equal(document.getElementById('food-2').attrs['aria-pressed'],'true');
  const card=find(body,x=>x.className.includes('recipe-card')&&x.textContent.includes('인분')&&!x.textContent.includes('제조량'));
  await button(card,'담기 +').click();await document.getElementById('confirm-add-menu').click();
  assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);
  await document.getElementById('selected-drawer-toggle').click();
  await button(body,'+').click();
  assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0].servings,3);
  await document.getElementById('mode-0').click();
  const next=find(body,x=>x.className.includes('recipe-card'));
  assert.match(next.textContent,/우리 집 재료/);assert.match(next.textContent,/새로 살 재료/);
  const selections=JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes;
  await button(next,'⊘ 앞으로 추천에서 제외').click();
  assert.equal(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds.length,0);
  assert.equal(document.getElementById('recipe-exclusion-message').textContent,'설정의 ‘제외한 메뉴 관리’에서 변경할 수 있어요.');
  assert.equal(document.getElementById('recipe-exclusion-notice').open,true);
  await document.getElementById('confirm-recipe-exclusion').click();
  assert.ok(!document.getElementById('recipe-exclusion-notice'));
  assert.equal(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds.length,1);
  assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes,selections);
});

test('기본 설정 관리창은 검색·개별 및 전체 복원·확인 취소·닫기를 처리하며 입력을 보존',async()=>{
  const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
  const {body,saved}=await load('settings',raw.slice(0,35).map(r=>r.id));
  const radios=all(body).filter(x=>x.tagName==='input'&&x.name==='servings');
  assert.equal(radios.length,4);
  const chosen=radios[3];chosen.checked=true;await chosen.fire('change');
  const trigger=document.getElementById('manage-excluded');await trigger.click();await settle();
  const dialog=find(body,x=>x.tagName==='dialog');assert.equal(dialog.open,true);
  const rows=()=>all(dialog).filter(x=>x.className==='excluded-row');
  assert.equal(rows().length,10);await button(dialog,'더 보기').click();assert.equal(rows().length,20);
  const search=document.getElementById('excluded-search');search.value=raw[30].name;await search.fire('input');
  assert.equal(rows().length,1);await button(rows()[0],'다시 추천받기').click();assert.equal(rows().length,0);
  await button(dialog,'실행 취소').click();assert.equal(rows().length,1);
  const restoreAll=all(dialog).find(x=>x.tagName==='button'&&x.textContent==='모두 다시 추천받기');
  await restoreAll.click();await button(dialog,'취소').click();
  assert.equal(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds.length,35);
  await restoreAll.click();
  const confirm=all(dialog).find(x=>x.tagName==='button'&&x.textContent==='모두 다시 추천받기'&&x!==restoreAll);
  await confirm.click();assert.equal(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds.length,0);
  assert.match(dialog.textContent,/제외한 메뉴가 없어요/);
  await button(dialog,'실행 취소').click();assert.equal(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds.length,35);
  await button(dialog,'닫기').click();
  assert.equal(document.getElementById('manage-excluded'),trigger);
  assert.equal(document.activeElement,trigger);
  assert.ok(all(body).includes(chosen));assert.equal(chosen.checked,true);
  await find(body,x=>x.tagName==='form').fire('submit');
  assert.equal(JSON.parse(saved.get('jmd_settings_v1'))['기본 식사 인원'],4);
});

test('홈에서 인원을 저장하고 보유 재료는 재료 선택의 별도 탭에 저장',async()=>{
 const {body,saved}=await load('home',[],{unconfigured:true});
 await document.getElementById('people-3').click();
 assert.equal(document.getElementById('people-3'),undefined);
 assert.equal(document.getElementById('pantry-quick-onion'),undefined);
 assert.ok(document.getElementById('home-start'));
 await load('ingredients',[],{search:'?tab=pantry'});
 await document.getElementById('pantry-quick-onion').click();
 assert.equal(JSON.parse(saved.get('jmd_settings_v1'))['기본 식사 인원'],3);
 assert.ok(document.getElementById('source-pantry').textContent.includes('1'));
 assert.match(body.textContent,/재료 선택하고 시작하기/);
});
test('메뉴 검색은 재료 해제 후에도 전체에서 찾고 닫으면 추천 조건을 복원',async()=>{
 const {body,saved}=await load('recipes');
 await document.getElementById('interest-onion').click();
 assert.equal(all(body).filter(x=>x.className==='recipe-card panel').length,0);
 await searchMenus('김치찌개');assert.ok(menuCards().length);
 await menuAddButton(menuCards()[0]).click();await document.getElementById('confirm-add-menu').click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);
 await document.getElementById('clear-menu-search').click();
 const updated=JSON.parse(saved.get('jmd_draft_v1'));
 assert.ok(updated.selectedIngredientIds.length>1);
 assert.equal(updated.activeInterestIds.includes('onion'),false);
 assert.match(body.textContent,/선택 메뉴 1개/);
});

test('장보기 보유별 구획·현재 인원·횟수·복사·체크와 초기화 취소·확인이 연결됨',async()=>{
 const {body,saved}=await load('shopping-list',['excluded'],{pantry:['onion'],draft:{schemaVersion:1,selectedIngredientIds:['squid'],selectedRecipes:[{recipeId:'squid-stir',times:2}],activeRecommendationMode:'재료 최대 활용형',checkedIngredientIds:[]}});
 assert.match(body.textContent,/구매할 재료/);assert.match(body.textContent,/우리 집 재료/);assert.match(body.textContent,/양념/);
 assert.match(body.textContent,/4인분/);
 await button(body,'+').click();
 assert.match(body.textContent,/5인분/);
 const owned=find(body,x=>x.className.includes('owned-disclosure'));assert.equal(owned.tagName,'section');
 assert.equal(document.getElementById('owned-shopping-summary').textContent,'우리 집 재료 1종');
 assert.ok(!owned.textContent.includes('필요량 확인'));
 const check=document.getElementById('check-squid');check.checked=true;await check.fire('change');
 let copied='';Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>{copied=text;}}}});
 await button(body,'목록 복사').click();
 assert.match(copied,/^오징어:/);assert.equal(copied.includes('양파'),false);assert.equal(copied.split('\n').length,1);
 await button(body,'새 장보기 시작').click();let dialog=find(body,x=>x.tagName==='dialog');await button(dialog,'취소').click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0].servings,5);
 await button(body,'새 장보기 시작').click();dialog=find(body,x=>x.tagName==='dialog');await button(dialog,'새 장보기 시작').click();
 assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes,[]);
 assert.deepEqual(JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds,['onion']);
 assert.deepEqual(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds,['excluded']);
});

test('이전 홈 보유 링크는 재료 선택 보유 탭으로 연결하고 보유 편집을 직접 열 수 있음',async()=>{
 await load('home',[],{hash:'#pantry'});
 assert.match(location.assigned,/ingredients.html\?tab=pantry$/);
 await load('ingredients',[],{search:'?tab=pantry'});
 assert.ok(document.getElementById('pantry-search'));
 assert.equal(document.getElementById('ingredient-search'),undefined);
 await document.getElementById('source-planned').click();
 assert.ok(document.getElementById('ingredient-search'));
});

test('재료 카테고리는 한 종류씩 표시하며 검색은 다른 종류도 찾고 저장한 재료를 유지',async()=>{
 const {body,saved}=await load('ingredients',[],{search:'?tab=planned'});
 assert.ok(document.getElementById('ingredient-quick-carrot'));
 assert.equal(document.getElementById('ingredient-quick-squid'),undefined);
 await document.getElementById('ingredient-category-1').click();
 assert.equal(document.getElementById('ingredient-quick-onion'),undefined);
 await document.getElementById('ingredient-quick-squid').click();
 assert.ok(JSON.parse(saved.get('jmd_draft_v1')).selectedIngredientIds.includes('squid'));
 const input=document.getElementById('ingredient-search');input.value='양파';await input.fire('input');
 assert.match(document.getElementById('ingredient-results').textContent,/양파/);
 await document.getElementById('ingredient-category-0').click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedIngredientIds.includes('squid'),true);
});
test('두 재료 탭은 선택·검색 요약 위와 카테고리·재료 목록 아래 구획으로 구성',async()=>{
 const {body}=await load('ingredients',[],{search:'?tab=pantry',pantry:['onion']});
 for(const tab of ['pantry','planned']){
  await document.getElementById(`source-${tab}`).click();
  const prefix=tab==='pantry'?'pantry':'ingredient';
  const summary=find(body,node=>node.className==='ingredient-workspace-summary');
  const browser=find(body,node=>node.className==='ingredient-browser');
  const selection=find(summary,node=>node.className==='ingredient-selection');
  const search=find(summary,node=>node.className==='ingredient-search');
  assert.equal(summary.tagName,'div');assert.equal(browser.tagName,'div');
  assert.ok(all(body).indexOf(summary)<all(body).indexOf(browser));
  assert.equal(selection.tagName,'section');assert.ok(selection.contains(document.getElementById(`${prefix}-selected-chips`)));
  assert.equal(search.tagName,'div');assert.ok(summary.contains(search));
  const input=document.getElementById(`${prefix}-search`),results=document.getElementById(`${prefix}-results`);
  const field=find(search,node=>node.className==='ingredient-search-field');
  const label=find(search,node=>node.tagName==='label');
  assert.equal(input.parent,field);assert.equal(label.attrs.htmlFor,input.id);
  assert.equal(label.textContent,'전체 재료 검색');assert.equal(label.className,'flow-heading');
  assert.equal(results.attrs.role,'listbox');assert.ok(search.contains(results));
  assert.equal(input.attrs['aria-controls'],results.id);assert.equal(input.attrs.role,'combobox');
  const submit=find(field,node=>node.className.split(' ').includes('ingredient-search-submit'));
  assert.equal(submit.tagName,'button');assert.equal(submit.id,`${prefix}-search-submit`);assert.match(submit.attrs['aria-label'],/검색/);
  const category=find(browser,node=>node.className==='ingredient-category-panel');
  const list=find(browser,node=>node.className==='ingredient-list-panel');
  assert.equal(category.tagName,'aside');assert.equal(list.tagName,'section');
  assert.equal(category.parent,browser);assert.equal(list.parent,browser);
  assert.equal(find(category,node=>node.tagName==='h2').textContent,'카테고리');
  assert.match(find(list,node=>node.tagName==='h2').textContent,/재료 목록/);
  assert.ok(category.contains(find(body,node=>node.className==='ingredient-categories')));
  assert.ok(category.contains(document.getElementById(`${prefix}-subcategories-0`)));
  assert.equal(find(list,node=>node.className==='ingredient-subcategories'),undefined);
  assert.ok(list.contains(find(body,node=>node.className==='quick-sections')));
  const current=()=>find(list,node=>node.className==='ingredient-current-category').textContent;
  assert.equal(current(),'(농산물 · 전체)');
  await document.getElementById(`${prefix}-subcategory-0-2`).click();assert.equal(current(),'(농산물 · 과일)');
  await document.getElementById(`${prefix}-category-1`).click();assert.equal(current(),'(육·수산 · 전체)');
  await document.getElementById(`${prefix}-subcategory-1-4`).click();assert.equal(current(),'(육·수산 · 알류)');
  await document.getElementById(`${prefix}-category--1`).click();
  assert.match(current(),/제철/);assert.ok(!current().includes('알류'));
  assert.equal(document.getElementById(`${prefix}-subcategories--1`),undefined);
  assert.equal(find(list,node=>node.className==='ingredient-subcategories'),undefined);
 }
});

test('두 재료 탭의 왼쪽 하위 분류는 독립적으로 접고 펼치며 현재 목록과 선택을 유지',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:['onion'],activeInterestIds:['onion'],selectedRecipes:[{recipeId:'kimchi-stew',times:2,servings:3}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 for(const tab of ['pantry','planned']){
  const {body,saved}=await load('ingredients',[],{search:`?tab=${tab}`,pantry:['onion'],draft});
  const prefix=tab==='pantry'?'pantry':'ingredient';
  const sidebar=find(body,node=>node.className==='ingredient-category-panel'),list=find(body,node=>node.className==='ingredient-list-panel');
  const current=()=>find(list,node=>node.className==='ingredient-current-category').textContent;
  const group=index=>document.getElementById(`${prefix}-subcategories-${index}`);
  const disclosure=index=>document.getElementById(`${prefix}-toggle-${index}`);
  const quick=()=>all(list).filter(node=>node.id?.startsWith(`${prefix}-quick-`));
  const main=document.getElementById(`${prefix}-category-0`);
  assert.ok(main.className.split(' ').includes('ingredient-category-main'));
  assert.equal(main.attrs['aria-pressed'],'true');
  assert.ok(find(sidebar,node=>node.className==='ingredient-category-row selected'&&node.contains(main)));
  assert.equal(all(sidebar).filter(node=>node.className==='ingredient-subcategories').length,4);
  for(let index=0;index<4;index++){
   assert.equal(disclosure(index).tagName,'button');
   assert.equal(disclosure(index).attrs['aria-controls'],group(index).id);
   assert.equal(disclosure(index).attrs['aria-expanded'],String(index===0));
   assert.equal(group(index).hidden,index!==0);
   assert.ok(sidebar.contains(group(index)));assert.equal(list.contains(group(index)),false);
  }
  assert.equal(disclosure(-1),undefined);assert.equal(group(-1),undefined);
  const input=document.getElementById(`${prefix}-search`);input.value='새우';await input.fire('input');
  await document.getElementById(`${prefix}-ingredient-more`).click();assert.equal(quick().length,48);
  const beforeDraft=JSON.parse(saved.get('jmd_draft_v1')),beforePreferences=JSON.parse(saved.get('jmd_recipe_preferences_v1'));
  const beforeRows=quick(),beforeResult=document.getElementById(`${prefix}-results`).children[0];
  disclosure(0).focus();await disclosure(0).click();
  assert.equal(group(0).hidden,true);assert.equal(disclosure(0).attrs['aria-expanded'],'false');
  assert.equal(disclosure(0).attrs['aria-label'],'농산물 세부 분류 펼치기');
  assert.equal(document.activeElement,disclosure(0));
  assert.equal(current(),'(농산물 · 전체)');assert.deepEqual(quick(),beforeRows);
  assert.equal(document.getElementById(`${prefix}-results`).children[0],beforeResult);
  await disclosure(1).click();await disclosure(0).click();
  assert.equal(group(0).hidden,false);assert.equal(group(1).hidden,false);
  assert.equal(disclosure(0).attrs['aria-label'],'농산물 세부 분류 접기');
  assert.equal(current(),'(농산물 · 전체)');assert.equal(quick().length,48);
  assert.equal(document.getElementById(`${prefix}-category-1`).attrs['aria-pressed'],'false');
  assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')),beforeDraft);
  assert.deepEqual(JSON.parse(saved.get('jmd_recipe_preferences_v1')),beforePreferences);
  await document.getElementById(`${prefix}-category-0`).click();assert.equal(quick().length,24);
  assert.equal(group(1).hidden,false);
  await document.getElementById(`${prefix}-subcategory-1-4`).click();
  assert.equal(current(),'(육·수산 · 알류)');assert.equal(document.getElementById(`${prefix}-category-1`).attrs['aria-pressed'],'true');
  assert.equal(document.getElementById(`${prefix}-subcategory-1-4`).attrs['aria-pressed'],'true');
  assert.equal(document.getElementById(`${prefix}-subcategory-0-0`).attrs['aria-pressed'],'false');
  assert.equal(group(0).hidden,false);assert.ok(document.getElementById(`${prefix}-quick-egg`));
  await document.getElementById(`${prefix}-quick-egg`).click();
  const selectedIds=tab==='pantry'?JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds:JSON.parse(saved.get('jmd_draft_v1')).selectedIngredientIds;
  assert.ok(selectedIds.includes('egg'));assert.equal(document.getElementById(`${prefix}-quick-egg`),undefined);
  const afterRows=quick();await disclosure(1).click();
  assert.equal(group(1).hidden,true);assert.equal(group(0).hidden,false);
  assert.deepEqual(quick(),afterRows);assert.equal(current(),'(육·수산 · 알류)');
  assert.equal(input.value,'새우');assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes,beforeDraft.selectedRecipes);
 }
});

test('두 재료 탭의 검색 버튼·키보드·선택 해제·더보기·재방문은 기존 메뉴를 보존',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:['onion'],activeInterestIds:['onion'],selectedRecipes:[{recipeId:'kimchi-stew',times:1,servings:3}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 for(const tab of ['pantry','planned']){
  let {body,saved}=await load('ingredients',[],{search:`?tab=${tab}`,pantry:['onion'],draft});
  const prefix=tab==='pantry'?'pantry':'ingredient';
  const selectedIds=()=>tab==='pantry'?JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds:JSON.parse(saved.get('jmd_draft_v1')).selectedIngredientIds;
  const menus=JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes;
  await document.getElementById(`${prefix}-subcategory-0-2`).click();
  const input=document.getElementById(`${prefix}-search`),results=document.getElementById(`${prefix}-results`);
  const submit=find(body,node=>node.className.split(' ').includes('ingredient-search-submit'));
  let blurPrevented=false;await submit.fire('mousedown',{preventDefault(){blurPrevented=true;}});assert.equal(blurPrevented,true);
  input.value='오징어';await input.fire('input');
  assert.equal(results.hidden,false);assert.match(results.textContent,/오징어/);
  assert.equal(document.getElementById(`${prefix}-quick-squid`),undefined);
  await input.fire('blur');assert.equal(results.hidden,true);assert.equal(input.attrs['aria-expanded'],'false');
  await submit.click();assert.equal(results.hidden,false);assert.equal(input.attrs['aria-expanded'],'true');assert.equal(document.activeElement,input);
  assert.equal(find(results,node=>node.className==='search-result-name').textContent,'오징어');
  await input.fire('keydown',{key:'ArrowDown'});assert.equal(input.attrs['aria-activedescendant'],`${prefix}-option-0`);
  await input.fire('keydown',{key:'Enter'});
  assert.ok(selectedIds().includes('squid'));assert.equal(input.value,'');assert.equal(results.hidden,true);assert.equal(document.activeElement,input);
  await find(body,node=>node.tagName==='button'&&node.attrs['aria-label']==='오징어 선택 해제').click();assert.ok(!selectedIds().includes('squid'));
  await document.getElementById(`${prefix}-category-0`).click();
  const quick=()=>all(body).filter(node=>node.id?.startsWith(`${prefix}-quick-`));
  assert.equal(quick().length,24);await document.getElementById(`${prefix}-ingredient-more`).click();assert.equal(quick().length,48);
  await document.getElementById(`${prefix}-quick-carrot`).click();
  assert.ok(selectedIds().includes('carrot'));assert.equal(document.getElementById(`${prefix}-quick-carrot`),undefined);
  assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes,menus);
  const nextDraft=JSON.parse(saved.get('jmd_draft_v1')),pantry=JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds;
  ({body,saved}=await load('ingredients',[],{search:`?tab=${tab}`,pantry,draft:nextDraft}));
  assert.ok(selectedIds().includes('carrot'));assert.equal(document.getElementById(`${prefix}-quick-carrot`),undefined);
  await find(body,node=>node.tagName==='button'&&node.attrs['aria-label']==='당근 선택 해제').click();
  assert.ok(document.getElementById(`${prefix}-quick-carrot`));assert.ok(selectedIds().includes('onion'));
  assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes,menus);
 }
});

test('선택 메뉴는 최초 세 행·항상 보이는 횟수 조정, 상세 펼침과 구매 체크는 독립',async()=>{
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const {body,saved}=await load('shopping-list',[],{pantry:['salt'],draft:{schemaVersion:1,selectedIngredientIds:['onion'],selectedRecipes:raw.slice(0,5).map(r=>({recipeId:r.id,times:1})),activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]}});
 const rows=()=>all(body).filter(x=>x.className==='selected-line');
 assert.equal(rows().length,3);
 assert.equal(document.getElementById(`minus-${raw[0].id}`).disabled,false);
 await document.getElementById(`plus-${raw[0].id}`).click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0].servings,3);
 await document.getElementById('toggle-selected').click();assert.equal(rows().length,5);
 const detail=all(body).find(x=>x.id?.startsWith('ingredient-detail-'));
 const useId=detail.attrs['aria-controls'];assert.equal(document.getElementById(useId).hidden,true);
 await detail.click();assert.equal(document.getElementById(useId).hidden,false);
 const ingredientId=useId.slice('uses-'.length);const check=document.getElementById(`check-${ingredientId}`);check.checked=true;await check.fire('change');
 assert.equal(document.getElementById(useId).hidden,false);
 await document.getElementById(`ingredient-detail-${ingredientId}`).click();assert.equal(document.getElementById(useId).hidden,true);
});

test('구매 최소는 관심 버튼을 숨기고 두 방식 모두 음식 종류를 노출하며 관심 선택을 보존',async()=>{
 const {body,saved}=await load('recipes');
 await document.getElementById('interest-onion').click();
 assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).activeInterestIds,[]);
 await document.getElementById('mode-0').click();
 assert.equal(document.getElementById('interest-onion'),undefined);
 assert.ok(document.getElementById('food-7'));
 assert.equal(document.getElementById('food-8'),undefined);
 assert.equal(document.getElementById('food-7').attrs['aria-label'],'소스·음료');
 assert.ok(all(document.getElementById('food-1')).some(n=>n.tagName==='br'));
 assert.equal(find(body,x=>x.className==='food-disclosure'),undefined);
 assert.ok(find(body,x=>x.className==='recipe-card panel'));
 await document.getElementById('mode-1').click();
 assert.equal(document.getElementById('interest-onion').attrs['aria-pressed'],'false');
});

test('요리 선택란은 음식 종류 아래 결과 수와 함께 배치하고 저장복원·빈 결과 초기화를 지원',async()=>{
 const initial={schemaVersion:1,selectedIngredientIds:['onion'],activeInterestIds:['onion'],selectedRecipes:[{recipeId:'kimchi-stew',times:2,servings:3}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[],selectedFoodCategories:[]};
 let {body,saved}=await load('recipes',[],{draft:initial});
 let select=document.getElementById('recipe-theme');
 assert.equal(select.tagName,'button');assert.equal(select.attrs.role,'combobox');assert.equal(select.attrs['aria-haspopup'],'listbox');assert.equal(select.attrs['aria-expanded'],'false');
 assert.equal(themeValue(),'어떤 요리가 좋으세요?');
 assert.equal(select.attrs['aria-controls'],'recipe-theme-options');
 const options=document.getElementById('recipe-theme-options');assert.equal(options.attrs.role,'listbox');assert.equal(options.hidden,true);
 await select.click();assert.equal(options.hidden,false);
 assert.equal(options.children.length,RECIPE_THEMES.length+1);
 assert.deepEqual(options.children.map(n=>n.textContent),['전체',...RECIPE_THEMES.map(theme=>theme.label)]);
 assert.deepEqual(options.children.map(n=>n.id),['all',...RECIPE_THEMES.map(theme=>theme.id)].map(value=>`recipe-theme-option-${value}`));
 assert.equal(options.textContent.includes('어떤 요리가 좋으세요?'),false);
 const order=all(body),controls=find(body,node=>node.className==='recommendation-controls'),heading=find(body,node=>node.className==='section-heading results-heading');
 assert.equal(controls.contains(select),false);assert.ok(heading.contains(select));
 const count=heading.children.find(node=>node.tagName==='span'&&node.attrs.role==='status');assert.ok(count);
 assert.match(count.textContent,/^\d+개$/);
 assert.ok(order.indexOf(document.getElementById('food-0'))<order.indexOf(select));assert.ok(order.indexOf(select)<order.indexOf(document.getElementById('menu-results')));
 await chooseTheme('special');
 const picker=find(body,node=>node.className==='recipe-theme-picker');
 const label=find(picker,node=>node.tagName==='label');assert.equal(label.textContent,'어떤 요리가 좋으세요?');assert.equal(label.className,'flow-heading');assert.equal(label.attrs.htmlFor,'recipe-theme');
 assert.equal(document.getElementById('recipe-theme').parent,picker);assert.equal(label.parent,picker);
 const descriptions=all(body).filter(node=>node.className.split(' ').includes('recipe-theme-description'));
 assert.equal(descriptions.length,0);
 assert.equal(document.activeElement,document.getElementById('recipe-theme'));assert.equal(document.getElementById('recipe-theme-options').hidden,true);assert.equal(themeValue(),themeLabel('special'));
 let current=JSON.parse(saved.get('jmd_draft_v1'));assert.equal(current.selectedTheme,'special');assert.deepEqual(current.selectedRecipes,initial.selectedRecipes);
 ({body,saved}=await load('recipes',[],{draft:current}));assert.equal(themeValue(),themeLabel('special'));
 await chooseTheme('all');
 current=JSON.parse(saved.get('jmd_draft_v1'));assert.equal(current.selectedTheme,'all');assert.deepEqual(current.selectedRecipes,initial.selectedRecipes);
 ({body,saved}=await load('recipes',[],{draft:current}));assert.equal(themeValue(),'전체');
 assert.equal(all(body).some(node=>node.className.split(' ').includes('recipe-theme-description')),false);
 const noMatch={...initial,selectedIngredientIds:['mfds-ingredient-f27dcdaf2369'],activeInterestIds:['mfds-ingredient-f27dcdaf2369'],activeRecommendationMode:'관심 재료 활용',selectedTheme:'light',selectedFoodCategories:['소스·음료']};
 ({body,saved}=await load('recipes',[],{draft:noMatch}));assert.ok(body.textContent.includes('선택한 테마에 맞는 추천 메뉴가 없어요.'));
 await document.getElementById('clear-recipe-theme').click();assert.equal(themeValue(),'전체');assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes,initial.selectedRecipes);
});

test('요리 선택 팝업은 키보드·바깥 클릭·검색으로 닫고 선택 전에는 저장값을 바꾸지 않음',async()=>{
 const {body,saved}=await load('recipes');
 await chooseTheme('special');
 const firstTheme=RECIPE_THEMES[0].id,lastTheme=RECIPE_THEMES.at(-1).id;
 const before=saved.get('jmd_draft_v1');
 let trigger=document.getElementById('recipe-theme'),options=document.getElementById('recipe-theme-options');
 assert.equal(trigger.attrs['aria-label'],`요리 선택: ${themeLabel('special')}`);
 await trigger.fire('keydown',{key:'ArrowDown'});assert.equal(options.hidden,false);
 assert.equal(trigger.attrs['aria-activedescendant'],'recipe-theme-option-special');
 assert.equal(document.getElementById('recipe-theme-option-special').attrs['aria-selected'],'true');
 await trigger.fire('keydown',{key:'End'});assert.equal(trigger.attrs['aria-activedescendant'],`recipe-theme-option-${lastTheme}`);
 assert.ok(document.getElementById(`recipe-theme-option-${lastTheme}`).className.split(' ').includes('active'));
 assert.equal(document.getElementById(`recipe-theme-option-${lastTheme}`).attrs['aria-selected'],'false');
 assert.equal(saved.get('jmd_draft_v1'),before);
 await trigger.fire('keydown',{key:'Escape'});assert.equal(options.hidden,true);assert.equal(trigger.attrs['aria-expanded'],'false');assert.equal(document.activeElement,trigger);assert.equal(saved.get('jmd_draft_v1'),before);
 await trigger.click();await trigger.fire('keydown',{key:'Home'});assert.equal(trigger.attrs['aria-activedescendant'],'recipe-theme-option-all');
 await trigger.fire('keydown',{key:'ArrowDown'});assert.equal(trigger.attrs['aria-activedescendant'],`recipe-theme-option-${firstTheme}`);
 await trigger.fire('keydown',{key:'ArrowUp'});assert.equal(trigger.attrs['aria-activedescendant'],'recipe-theme-option-all');
 await trigger.fire('keydown',{key:'Enter'});assert.equal(themeValue(),'전체');
 trigger=document.getElementById('recipe-theme');options=document.getElementById('recipe-theme-options');
 assert.equal(options.hidden,true);assert.equal(document.activeElement,trigger);assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedTheme,'all');
 await trigger.fire('keydown',{key:' '});assert.equal(options.hidden,false);
 await trigger.fire('keydown',{key:'End'});await trigger.fire('keydown',{key:' '});assert.equal(themeValue(),themeLabel(lastTheme));
 trigger=document.getElementById('recipe-theme');options=document.getElementById('recipe-theme-options');
 const selected=saved.get('jmd_draft_v1');
 await trigger.click();await trigger.fire('keydown',{key:'Tab'});assert.equal(options.hidden,true);assert.equal(saved.get('jmd_draft_v1'),selected);
 await trigger.click();await body.fire('click',{target:body});assert.equal(options.hidden,true);assert.equal(trigger.attrs['aria-expanded'],'false');
 await trigger.click();await searchMenus('김치');assert.equal(options.hidden,true);assert.equal(trigger.attrs['aria-expanded'],'false');
 await document.getElementById('clear-menu-search').click();assert.equal(themeValue(),themeLabel(lastTheme));assert.equal(document.getElementById('recipe-theme-options').hidden,true);
});

test('요리 분류 팝업과 전체 이름 검색은 구분하고 기존 장보기 조건 보존',async()=>{
 const initial={schemaVersion:1,selectedIngredientIds:['onion','potato'],activeInterestIds:['potato'],selectedRecipes:[{recipeId:'paik-qWbHSOplcvY',times:2,servings:3}],activeRecommendationMode:'관심 재료 활용',checkedIngredientIds:[],selectedFoodCategories:['국·찌개']};
 const {body,saved}=await load('recipes',[],{draft:initial,pantry:['onion']});
 await document.getElementById('open-menu-browse').click();await document.getElementById('food-0').click();
 await chooseTheme('special');await searchMenus('짜장면');
 assert.ok(menuCards().some(card=>card.textContent.includes('짜장면')));
 const before=JSON.parse(saved.get('jmd_draft_v1')),preferences=saved.get('jmd_recipe_preferences_v1');assert.equal(before.selectedTheme,'special');
 assert.equal(find(body,node=>node.className==='recipe-theme-picker').hidden,true);
 await document.getElementById('clear-menu-search').click();assert.equal(document.getElementById('open-menu-browse').attrs['aria-selected'],'true');assert.equal(themeValue(),themeLabel('special'));assert.ok(menuCards().length>0);
 await chooseTheme('light');await searchMenus('김치찌개');
 assert.ok(menuCards().some(card=>card.textContent.includes('김치찌개')));
 const after=JSON.parse(saved.get('jmd_draft_v1'));assert.equal(after.selectedTheme,'light');assert.deepEqual({...after,selectedTheme:before.selectedTheme,menuQuery:before.menuQuery},before);assert.equal(saved.get('jmd_recipe_preferences_v1'),preferences);
});

test('탐색 탭은 음식 종류를 따르고 전체 검색은 추천 제외·종류와 무관하며 모든 재료를 담음',async()=>{
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8')),recipe=raw.find(r=>r.id==='paik-qWbHSOplcvY');
 const {body,saved}=await load('recipes',[recipe.id],{draft:{schemaVersion:1,selectedIngredientIds:[],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:[],checkedIngredientIds:[],selectedFoodCategories:['면요리']}});
 let input=document.getElementById('menu-search');assert.equal(input.attrs.placeholder,'전체 메뉴 검색');assert.equal(input.attrs['aria-label'],'전체 메뉴 검색');
 for(const id of ['menu-browse-panel','close-menu-browse','menu-search-list'])assert.equal(document.getElementById(id),undefined);
 assert.equal(all(body).some(node=>node.className.includes('search-menu-option')),false);
 const opener=document.getElementById('open-menu-browse');assert.equal(opener.tagName,'button');assert.equal(opener.attrs.role,'tab');assert.equal(opener.attrs['aria-controls'],'menu-results');assert.equal(document.getElementById('mode-0').attrs['aria-selected'],'true');
 await opener.click();assert.notEqual(document.activeElement,input);assert.equal(document.getElementById('open-menu-browse').attrs['aria-selected'],'true');assert.equal(document.getElementById('recommendation-filters').hidden,false);
 assert.equal(find(body,node=>node.className==='interest-section'),undefined);assert.equal(menuCards().length,8);
 const browseNames=menuCards().map(card=>card.children.find(node=>node.tagName==='h3').textContent),count=()=>find(body,node=>node.className==='menu-search-total').textContent;
 assert.equal(count(),`${raw.filter(isOfferedRecipe).length}개`);assert.equal(document.getElementById('clear-menu-search').hidden,true);
 input=document.getElementById('menu-search');input.value='김';await input.fire('input');assert.equal(menuCards().length,8);
 const heading=find(body,node=>node.className.includes('results-heading'));assert.equal(heading.hidden,true);assert.equal(document.getElementById('recommendation-filters').hidden,true);assert.equal(find(body,node=>node.className==='recipe-find-methods').hidden,true);
 assert.match(count(),/검색 결과 \d+개$/);assert.ok(!count().includes('개 중'));const firstCount=count();await document.getElementById('more').click();assert.equal(menuCards().length,16);assert.equal(count(),firstCount);
 await document.getElementById('clear-menu-search').click();assert.equal(input.value,'');assert.equal(document.activeElement,input);assert.equal(JSON.parse(saved.get('jmd_draft_v1')).menuQuery,'');
 assert.equal(document.getElementById('clear-menu-search').hidden,true);assert.equal(document.getElementById('open-menu-browse').attrs['aria-selected'],'true');assert.equal(document.getElementById('recommendation-filters').hidden,false);assert.equal(heading.hidden,false);assert.equal(count(),`${raw.filter(isOfferedRecipe).length}개`);
 assert.deepEqual(menuCards().map(card=>card.children.find(node=>node.tagName==='h3').textContent),browseNames);
 input.value='고추장';await input.fire('input');await input.fire('keydown',{key:'Escape'});assert.equal(input.value,'');assert.equal(document.getElementById('open-menu-browse').attrs['aria-selected'],'true');assert.equal(document.activeElement,input);
 input=await searchMenus(recipe.name);const card=menuCards().find(card=>card.textContent.includes('백종원')&&menuAddButton(card)?.attrs['aria-label']===`${recipe.name} 담기`);assert.ok(card);
 await input.fire('keydown',{key:'ArrowDown'});assert.equal(document.activeElement,menuAddButton(menuCards()[0]));await menuAddButton(card).click();await document.getElementById('confirm-add-menu').click();
 const draft=JSON.parse(saved.get('jmd_draft_v1'));assert.equal(draft.selectedRecipes[0].recipeId,recipe.id);assert.equal(draft.menuQuery,recipe.name);assert.equal(document.getElementById('menu-search').value,recipe.name);assert.equal(document.activeElement,document.getElementById('results-title'));
 assert.deepEqual(draft.selectedFoodCategories,['면요리']);assert.equal(draft.activeRecommendationMode,'추가 구매 최소');const added=menuCards().map(menuAddButton).find(node=>node.attrs['aria-label']===`${recipe.name} 담기`&&node.disabled);assert.ok(added);assert.equal(added.textContent,'담김');
 const shopping=await load('shopping-list',[],{draft,pantry:['onion']});assert.equal(document.getElementById('check-water'),undefined);
 for(const id of new Set(recipe.ingredients.map(i=>i.ingredientId).filter(id=>id!=='water')))assert.ok(document.getElementById(`ingredient-detail-${id}`),`장보기 누락: ${id}`);assert.match(shopping.body.textContent,/양념/);
});

test('전체 검색의 지우기·Escape는 테마·종류·추천 방식·활용 재료를 복원',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:['onion','potato'],activeInterestIds:['potato'],selectedRecipes:[{recipeId:'kimchi-stew',times:1,servings:3}],activeRecommendationMode:'관심 재료 활용',selectedTheme:'light',selectedFoodCategories:['국·찌개'],checkedIngredientIds:[]};
 const {body,saved}=await load('recipes',[],{draft});const before=JSON.parse(saved.get('jmd_draft_v1'));
 const picker=find(body,node=>node.className==='recipe-theme-picker'),methods=find(body,node=>node.className==='recipe-find-methods');assert.equal(document.getElementById('mode-1').attrs['aria-selected'],'true');
 await searchMenus('짜장면');assert.ok(menuCards().some(card=>card.textContent.includes('짜장면')));assert.equal(picker.hidden,true);assert.equal(methods.hidden,true);assert.equal(document.getElementById('recommendation-filters').hidden,true);assert.equal(document.getElementById('results-title').parent.hidden,false);
 await document.getElementById('clear-menu-search').click();assert.equal(picker.hidden,false);assert.equal(methods.hidden,false);assert.equal(document.getElementById('recommendation-filters').hidden,false);assert.equal(document.getElementById('mode-1').attrs['aria-selected'],'true');assert.equal(document.getElementById('open-menu-browse').attrs['aria-selected'],'false');assert.equal(themeValue(),themeLabel('light'));assert.equal(document.getElementById('interest-potato').attrs['aria-pressed'],'true');assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')),before);
 await searchMenus('고추장');await document.getElementById('menu-search').fire('keydown',{key:'Escape'});assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')),before);assert.equal(document.getElementById('mode-1').attrs['aria-selected'],'true');
});

test('탐색 카드 재료 정보와 메뉴 찾기 세 탭은 조건을 보존하며 키보드로 전환',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:['onion','potato'],activeInterestIds:['potato'],selectedRecipes:[{recipeId:'kimchi-stew',times:1,servings:2}],activeRecommendationMode:'관심 재료 활용',selectedFoodCategories:['국·찌개'],checkedIngredientIds:[]};
 const {body,saved}=await load('recipes',[],{draft});const ids=['open-menu-browse','mode-0','mode-1'];
 const tabs=find(body,node=>node.className==='mode-tabs recipe-view-tabs');assert.equal(tabs.attrs.role,'tablist');assert.deepEqual(tabs.children.map(node=>node.id),ids);
 for(const id of ids){const tab=document.getElementById(id);assert.equal(tab.attrs.role,'tab');assert.equal(tab.attrs['aria-controls'],'menu-results');}
 const browseIcon=find(document.getElementById('open-menu-browse'),node=>node.tagName==='svg');
 assert.ok(browseIcon);assert.equal(browseIcon.attrs['aria-hidden'],'true');assert.ok(find(browseIcon,node=>node.tagName==='path'));
 assert.equal(find(body,node=>node.className==='food-filter-check'),undefined);
 assert.equal(document.getElementById('food-3').attrs['aria-pressed'],'true');
 assert.ok(document.getElementById('food-3').className.split(' ').includes('selected'));
 assert.equal(document.getElementById('food-1').attrs['aria-pressed'],'false');
 await document.getElementById('food-1').click();assert.equal(document.getElementById('food-1').attrs['aria-pressed'],'true');assert.equal(document.getElementById('food-3').attrs['aria-pressed'],'false');
 assert.equal(find(body,node=>node.className==='food-filter-check'),undefined);
 await document.getElementById('food-1').click();assert.equal(document.getElementById('food-1').attrs['aria-pressed'],'false');
 assert.equal(document.getElementById('food-0').attrs['aria-pressed'],'true');
 assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedFoodCategories,[]);
 await document.getElementById('food-3').click();assert.equal(document.getElementById('food-3').attrs['aria-pressed'],'true');
 const selected=()=>ids.filter(id=>document.getElementById(id).attrs['aria-selected']==='true');assert.deepEqual(selected(),['mode-1']);
 await document.getElementById('open-menu-browse').click();const info=find(menuCards()[0],node=>node.className==='recipe-options');assert.ok(info);await info.children[0].click();assert.equal(info.open,true);assert.ok(find(info,node=>node.tagName==='dd'));await body.fire('click',{target:body});assert.equal(info.open,false);
 assert.equal(find(body,node=>node.className==='interest-section'),undefined);
 await document.getElementById('mode-0').click();assert.deepEqual(selected(),['mode-0']);await document.getElementById('mode-1').click();assert.deepEqual(selected(),['mode-1']);assert.equal(document.getElementById('interest-potato').attrs['aria-pressed'],'true');
 await document.getElementById('mode-1').fire('keydown',{key:'Home'});assert.deepEqual(selected(),['open-menu-browse']);assert.equal(document.activeElement,document.getElementById('open-menu-browse'));
 await document.getElementById('open-menu-browse').fire('keydown',{key:'End'});assert.deepEqual(selected(),['mode-1']);await document.getElementById('mode-1').fire('keydown',{key:'ArrowRight'});assert.deepEqual(selected(),['open-menu-browse']);await document.getElementById('open-menu-browse').fire('keydown',{key:'ArrowLeft'});assert.deepEqual(selected(),['mode-1']);
 const after=JSON.parse(saved.get('jmd_draft_v1'));assert.deepEqual(after.activeInterestIds,draft.activeInterestIds);assert.deepEqual(after.selectedFoodCategories,draft.selectedFoodCategories);assert.deepEqual(after.selectedRecipes,draft.selectedRecipes);assert.equal(after.activeRecommendationMode,draft.activeRecommendationMode);
});

test('전체 검색에서 추천 제외 안내를 닫으면 검색·선택을 유지하고 보이는 제목으로 복귀',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:['onion','potato'],activeInterestIds:['potato'],selectedRecipes:[{recipeId:'kimchi-stew',times:1,servings:3}],activeRecommendationMode:'관심 재료 활용',selectedFoodCategories:['국·찌개'],selectedTheme:'all',checkedIngredientIds:[]};
 const {body,saved}=await load('recipes',[],{draft});await searchMenus('김치');const before=JSON.parse(saved.get('jmd_draft_v1'));
 const card=menuCards()[0],name=card.children.find(node=>node.tagName==='h3').textContent,info=find(card,node=>node.className==='recipe-options');
 await info.children[0].click();assert.equal(info.open,true);
 const exclude=button(info,'⊘ 앞으로 추천에서 제외');exclude.focus();await exclude.click();
 assert.equal(document.getElementById('recipe-exclusion-notice').open,true);assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')),before);
 assert.deepEqual(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds,[]);
 await document.getElementById('cancel-recipe-exclusion').click();assert.equal(info.open,true);assert.equal(document.activeElement,exclude);
 await exclude.click();await document.getElementById('confirm-recipe-exclusion').click();
 assert.equal(document.getElementById('recipe-exclusion-notice'),undefined);assert.equal(JSON.parse(saved.get('jmd_recipe_preferences_v1')).excludedRecipeIds.length,1);assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')),before);assert.equal(document.getElementById('menu-search').value,'김치');assert.equal(find(body,node=>node.className==='recipe-find-methods').hidden,true);assert.equal(document.activeElement,document.getElementById('results-title'));assert.ok(menuCards().some(node=>node.children.some(child=>child.tagName==='h3'&&child.textContent===name)));
});

test('검색 메뉴를 담으면 재료가 자동 추가되고 삭제 시 직접 선택 재료만 보존',async()=>{
 const {body,saved}=await load('recipes',[],{draft:{schemaVersion:1,selectedIngredientIds:['onion'],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:['onion'],checkedIngredientIds:[]}});
 await searchMenus('김치찌개');
 const choice=menuAddButton(menuCards()[0]);await choice.click();await document.getElementById('confirm-add-menu').click();
 let d=JSON.parse(saved.get('jmd_draft_v1'));assert.ok(d.selectedIngredientIds.length>1);assert.deepEqual(d.manualIngredientIds,['onion']);
 await document.getElementById('selected-drawer-toggle').click();
 await document.getElementById(`minus-${d.selectedRecipes[0].recipeId}`).click();await document.getElementById(`minus-${d.selectedRecipes[0].recipeId}`).click();await button(body,'메뉴 삭제').click();
 d=JSON.parse(saved.get('jmd_draft_v1'));assert.deepEqual(d.selectedRecipes,[]);assert.deepEqual(d.selectedIngredientIds,['onion']);
});

test('이번 요리 재료 선택 해제·개별 재선택과 모드 전환 후 유지',async()=>{
 const {body,saved}=await load('recipes',[],{draft:{schemaVersion:1,selectedIngredientIds:['onion','squid'],selectedRecipes:[],activeRecommendationMode:'관심 재료 활용',activeInterestIds:['onion'],checkedIngredientIds:[]}});
 assert.ok(document.getElementById('toggle-all-interests'));
 assert.equal(body.textContent.includes('여러 개를 고르면, 그 재료가 모두'),false);
 assert.equal(document.getElementById('toggle-all-interests').textContent,'선택 해제');
 await document.getElementById('toggle-all-interests').click();
 assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).activeInterestIds,[]);
 assert.equal(document.getElementById('toggle-all-interests').disabled,true);
 assert.match(body.textContent,/이번 요리에 어떤 재료를 쓸까요/);
 assert.equal(document.getElementById('menu-results').textContent,'재료를 고르면 추천 메뉴가 여기에 보여요.');
 await document.getElementById('interest-squid').click();
 assert.equal(document.getElementById('toggle-all-interests').disabled,false);
 await document.getElementById('mode-0').click();assert.equal(document.getElementById('toggle-all-interests'),undefined);
 await document.getElementById('mode-1').click();
 assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).activeInterestIds,['squid']);
 assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')).selectedIngredientIds,['onion','squid']);
});

test('보유·구매 예정 재료는 선택하면 아래에서 숨고 위에서 해제하면 복원',async()=>{
 for(const tab of ['pantry','planned']) {
  const {body}=await load('ingredients',[],{search:`?tab=${tab}`,draft:{schemaVersion:1,selectedIngredientIds:[],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:[],checkedIngredientIds:[]}});
  const prefix=tab==='pantry'?'pantry':'ingredient';
  assert.ok(document.getElementById(`${prefix}-quick-onion`));
  await document.getElementById(`${prefix}-quick-onion`).click();
  assert.equal(document.getElementById(`${prefix}-quick-onion`),undefined);
  const selected=all(body).find(x=>x.tagName==='button'&&x.attrs['aria-label']==='양파 선택 해제');assert.ok(selected);await selected.click();
  assert.ok(document.getElementById(`${prefix}-quick-onion`));
 }
});

test('보유 선택 태그의 측정된 첫 한 줄만 표시하며 더 보기·접기와 폭 변경을 처리',async()=>{
 let measure;
 globalThis.ResizeObserver=class {constructor(callback){measure=callback;}observe(){}disconnect(){}};
 try {
  const {body}=await load('ingredients',[],{search:'?tab=pantry',pantry:['onion','potato','carrot','enoki','salt','oil']});
  const chips=document.getElementById('pantry-selected-chips').children.filter(x=>!x.className.includes('selection-more'));
  chips.forEach((chip,index)=>{chip.offsetTop=Math.floor(index/2)*56;});measure();
  assert.equal(chips.filter(x=>!x.hidden).length,2);
  await find(body,x=>x.className.includes('selection-more')).click();assert.equal(chips.filter(x=>!x.hidden).length,6);
  await button(body,'− 접기').click();assert.equal(chips.filter(x=>!x.hidden).length,2);
  chips.forEach(chip=>{chip.offsetTop=0;});measure();
  assert.equal(chips.filter(x=>!x.hidden).length,6);assert.equal(find(body,x=>x.className.includes('selection-more')).hidden,true);
  assert.equal(find(body,x=>x.className==='selection-heading'),undefined);
 } finally {delete globalThis.ResizeObserver;}
});

test('관심 선택 태그의 측정된 첫 한 줄만 표시하며 더 보기·접기와 폭 변경을 처리',async()=>{
 let measure;
 globalThis.ResizeObserver=class {constructor(callback){measure=callback;}observe(){}disconnect(){}};
 try {
  const {body}=await load('ingredients',[],{search:'?tab=planned',draft:{schemaVersion:1,selectedIngredientIds:['onion','potato','carrot','enoki','salt','oil'],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:[],checkedIngredientIds:[]}});
  const chips=document.getElementById('ingredient-selected-chips').children.filter(x=>!x.className.includes('selection-more'));
  chips.forEach((chip,index)=>{chip.offsetTop=Math.floor(index/2)*56;});measure();
  assert.equal(chips.filter(x=>!x.hidden).length,2);
  await find(body,x=>x.className.includes('selection-more')).click();assert.equal(chips.filter(x=>!x.hidden).length,6);
  await button(body,'− 접기').click();assert.equal(chips.filter(x=>!x.hidden).length,2);
  chips.forEach(chip=>{chip.offsetTop=0;});measure();
  assert.equal(chips.filter(x=>!x.hidden).length,6);assert.equal(find(body,x=>x.className.includes('selection-more')).hidden,true);
  assert.equal(find(body,x=>x.className==='selection-heading'),undefined);
 } finally {delete globalThis.ResizeObserver;}
});

test('검색·추천 담기는 사전 확인 모달로 재료를 나누고 취소·확인 전까지 저장하지 않음',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:['kimchi'],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:[],checkedIngredientIds:[]};
 const {body,saved}=await load('recipes',[],{draft,pantry:['onion','minced-garlic']});
 await searchMenus('김치찌개');
 const choice=menuCards().map(menuAddButton).find(node=>node.attrs['aria-label']==='김치찌개 담기');choice.focus();
 const before=saved.get('jmd_draft_v1');await choice.click();
 let dialog=document.getElementById('add-menu-dialog');assert.ok(dialog.open);assert.equal(saved.get('jmd_draft_v1'),before);
 assert.match(dialog.textContent,/김치찌개 메뉴를 담으시겠습니까/);assert.match(dialog.textContent,/새로운 재료:/);assert.match(dialog.textContent,/장바구니 재료: 김치/);
 assert.equal(document.getElementById('add-menu-materials').textContent.includes('양파'),false);
 await document.getElementById('cancel-add-menu').click();assert.equal(saved.get('jmd_draft_v1'),before);assert.equal(document.activeElement,choice);
 await choice.click();dialog=document.getElementById('add-menu-dialog');await dialog.fire('cancel');dialog.close();assert.equal(saved.get('jmd_draft_v1'),before);
 await choice.click();await document.getElementById('confirm-add-menu').click();
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);assert.equal(document.getElementById('add-menu-dialog'),undefined);assert.equal(document.getElementById('added-menu-feedback'),undefined);
 assert.equal(document.getElementById('menu-search').value,'김치찌개');
 assert.equal(document.activeElement,document.getElementById('results-title'));
});

test('추천 재료가 모두 보유 상태이면 구매 불필요 표시·확인 후에만 추가',async()=>{
 const ingredients=JSON.parse(await readFile(new URL('../data/ingredients.json',import.meta.url),'utf8'));
 const {body,saved}=await load('recipes',[],{pantry:ingredients.map(i=>i.id)});
 const card=all(body).find(x=>x.className==='recipe-card panel');assert.ok(card);
 await button(card,'담기 +').click();assert.match(document.getElementById('add-menu-dialog').textContent,/우리 집 재료로 만들 수 있어요/);
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,0);
 await document.getElementById('confirm-add-menu').click();assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);
});

test('원본 4인분도 설정 인분으로 시작하고 1인분 증감·취소·삭제·복원을 처리',async()=>{
 const {aggregate,totalText}=await import('../js/shopping-list.js');
 const ingredients=JSON.parse(await readFile(new URL('../data/ingredients.json',import.meta.url),'utf8'));
 const recipes=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const recipe=recipes.find(r=>r.id==='kimchi-stew');assert.equal(recipe.baseServings,4);
 for(const people of [2,3]) {
  const draft={schemaVersion:1,selectedIngredientIds:[],selectedRecipes:[{recipeId:recipe.id,times:1}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
  const {body,saved}=await load('shopping-list',[],{people,draft});
  const count=()=>find(body,x=>x.className==='times-value').textContent;
  assert.equal(find(body,x=>x.attrs['data-settings']!==undefined).getAttribute('aria-label'),'설정');
  assert.equal(count(),`${people}인분`);
  const meat=recipe.ingredients.find(i=>i.amount!==null&&i.unit==='g');
  const verifyAmount=servings=>{
   const row=aggregate(ingredients,recipes,[{recipeId:recipe.id,times:1,servings}],people).find(r=>r.ingredient.id===meat.ingredientId);
   assert.ok(document.getElementById(`ingredient-detail-${meat.ingredientId}`).textContent.includes(totalText(row)));
  };
  verifyAmount(people);
  await document.getElementById(`plus-${recipe.id}`).click();assert.equal(count(),`${people+1}인분`);verifyAmount(people+1);
  await document.getElementById(`minus-${recipe.id}`).click();assert.equal(count(),`${people}인분`);
  for(let i=people;i>1;i--)await document.getElementById(`minus-${recipe.id}`).click();
  assert.equal(count(),'1인분');verifyAmount(1);
  await document.getElementById(`minus-${recipe.id}`).click();
  let dialog=find(body,x=>x.tagName==='dialog');assert.equal(dialog.open,true);
  assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes[0].servings,1);
  await button(dialog,'취소').click();assert.equal(count(),'1인분');
  await document.getElementById(`minus-${recipe.id}`).click();dialog=find(body,x=>x.tagName==='dialog');
  await dialog.fire('cancel');dialog.close();assert.equal(count(),'1인분');
  const restored=await load('shopping-list',[],{people:4,draft:JSON.parse(saved.get('jmd_draft_v1'))});
  assert.equal(find(restored.body,x=>x.className==='times-value').textContent,'1인분');
  await document.getElementById(`minus-${recipe.id}`).click();
  await button(find(restored.body,x=>x.tagName==='dialog'),'메뉴 삭제').click();
  assert.match(restored.body.textContent,/선택 메뉴 0개/);
  assert.equal(document.getElementById(`check-${meat.ingredientId}`),undefined);
 }
});


test('구매 재료 전체 선택·해제, 선택 복사·제외, 필요량 갱신·저장 복원·초기화',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:[],selectedRecipes:[{recipeId:'squid-stir',times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 const {body,saved}=await load('shopping-list',[],{pantry:['onion'],draft});
 assert.equal(document.getElementById('copy-selected').disabled,true);
 assert.equal(document.getElementById('exclude-selected-ingredients').disabled,true);
 assert.equal(document.getElementById('check-onion'),undefined);
 await document.getElementById('toggle-shopping-selection').fire('change');
 assert.equal(document.getElementById('toggle-shopping-selection').checked,true);
 const purchaseIds=JSON.parse(saved.get('jmd_draft_v1')).checkedIngredientIds;assert.ok(purchaseIds.length>1);assert.equal(purchaseIds.includes('onion'),false);
 await document.getElementById('toggle-shopping-selection').fire('change');assert.equal(document.getElementById('copy-selected').disabled,true);
 const select=async id=>{const check=document.getElementById(`check-${id}`);check.checked=true;await check.fire('change');};
 await select('squid');await select('salt');
 let copied='';Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>{copied=text;}}}});
 await document.getElementById('copy-selected').click();assert.equal(copied.split('\n').length,2);assert.ok(copied.includes('오징어:'));assert.ok(copied.includes('소금:'));assert.equal(copied.includes('양파'),false);
 await document.getElementById('exclude-selected-ingredients').click();
 await find(body,x=>x.tagName==='button'&&x.textContent.startsWith('지금은 안 사고 싶어요')).click();
 assert.equal(document.getElementById('check-squid'),undefined);assert.equal(document.getElementById('check-salt'),undefined);
 assert.match(document.getElementById('excluded-shopping-summary').textContent,/2개/);
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);
 const before=find(body,x=>x.className.includes('excluded-shopping')).textContent;
 await document.getElementById('plus-squid-stir').click();
 assert.notEqual(find(body,x=>x.className.includes('excluded-shopping')).textContent,before);
 await document.getElementById('toggle-shopping-selection').fire('change');await document.getElementById('copy-selected').click();
 assert.equal(copied.includes('오징어:'),false);assert.equal(copied.includes('소금:'),false);
 const restored=await load('shopping-list',[],{pantry:['onion'],draft:JSON.parse(saved.get('jmd_draft_v1'))});
 assert.equal(document.getElementById('check-squid'),undefined);
 await find(restored.body,x=>x.attrs['aria-label']==='오징어 구매 목록에 복원').click();
 assert.equal(document.getElementById('check-squid').checked,false);
 assert.match(document.getElementById('excluded-shopping-summary').textContent,/1개/);
 await document.getElementById('toggle-shopping-selection').fire('change');
 // A failed clipboard call offers exactly the same selected text for manual copying.
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async()=>{throw Error('blocked');}}}});
 await document.getElementById('copy-selected').click();
 const fallback=find(restored.body,x=>x.tagName==='textarea');assert.ok(fallback);assert.equal(fallback.value.includes('소금:'),false);assert.equal(fallback.value.includes('양파:'),false);
 await button(restored.body,'새 장보기 시작').click();await button(find(restored.body,x=>x.tagName==='dialog'),'새 장보기 시작').click();
 assert.deepEqual(JSON.parse(restored.saved.get('jmd_draft_v1')).excludedShoppingIngredientIds||[],[]);
});


test('제목 체크는 부분 선택을 나타내고 제외 이유 취소·보유 저장·재방문을 처리',async()=>{
 const draft={schemaVersion:1,selectedIngredientIds:[],selectedRecipes:[{recipeId:'squid-stir',times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 const {body,saved}=await load('shopping-list',[],{draft});
 assert.equal(find(body,x=>x.className.includes('shopping-toolbar')),undefined);
 assert.equal(document.getElementById('toggle-shopping-selection').checked,false);
 const check=document.getElementById('check-minced-garlic')||all(body).find(x=>x.tagName==='input'&&x.id.startsWith('check-')&&x.attrs['aria-label'].includes('마늘'));
 assert.ok(check);const id=check.id.slice(6);check.checked=true;await check.fire('change');
 assert.equal(document.getElementById('toggle-shopping-selection').indeterminate,true);
 assert.equal(find(body,x=>x.className.includes('purchase-selection-count')).textContent,'선택 1종');
 await document.getElementById('exclude-selected-ingredients').click();
 let dialog=find(body,x=>x.tagName==='dialog');await button(dialog,'취소').click();
 assert.equal(document.getElementById(`check-${id}`).checked,true);
 assert.deepEqual(JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds,[]);
 await document.getElementById('exclude-selected-ingredients').click();
 dialog=find(body,x=>x.tagName==='dialog');await find(dialog,x=>x.tagName==='button'&&x.textContent.startsWith('이미 있어요')).click();
 assert.equal(document.getElementById(`check-${id}`),undefined);
 assert.ok(document.getElementById(`ingredient-detail-${id}`));
 assert.equal(find(body,x=>x.className.includes('owned-disclosure')).tagName,'section');
 assert.ok(JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds.includes(id));
 const current=JSON.parse(saved.get('jmd_draft_v1'));assert.equal(current.excludedShoppingIngredientIds.includes(id),false);assert.equal(current.checkedIngredientIds.includes(id),false);
 const restored=await load('shopping-list',[],{pantry:[id],draft:current});
 assert.equal(document.getElementById(`check-${id}`),undefined);
 assert.ok(document.getElementById(`ingredient-detail-${id}`));
 await button(restored.body,'새 장보기 시작').click();await button(find(restored.body,x=>x.tagName==='dialog'),'새 장보기 시작').click();
 assert.ok(JSON.parse(restored.saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds.includes(id));
});


test('공개 추천메뉴는 사진과 출처 여백 없이 메뉴 담기를 유지',async()=>{
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const candidate=raw.find(r=>isOfferedRecipe(r)&&r.ingredients.some(i=>i.ingredientId==='onion'));
 const {body,saved}=await load('recipes',raw.filter(r=>r.id!==candidate.id).map(r=>r.id));
 assert.equal(all(body).some(x=>['recipe-image','recipe-visual','photo-credit'].includes(x.className)),false);
 const card=find(body,x=>x.className.includes('recipe-card'));assert.ok(card);await button(card,'담기 +').click();await document.getElementById('confirm-add-menu').click();assert.equal(JSON.parse(saved.get('jmd_draft_v1')).selectedRecipes.length,1);
 const shopping=await load('shopping-list',[],{draft:JSON.parse(saved.get('jmd_draft_v1'))});assert.equal(all(shopping.body).some(x=>x.tagName==='img'),false);
});


test('생성 사진이 있는 추천도 이미지와 AI 표식을 숨기고 검색은 유지',async()=>{
 // Verify the generated-photo card independently of the growing menu ranking.
 const raw=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const {body}=await load('recipes',raw.filter(r=>r.id!=='kimchi-stew').map(r=>r.id));
 assert.equal(all(body).some(x=>x.tagName==='img'||x.className==='ai-image-label'),false);
 await searchMenus('김치찌개');
 assert.equal(all(document.getElementById('menu-results')).some(x=>x.tagName==='img'),false);
});


test('제철은 별도 분류 탭으로 존재하며 각 보유·관심에 선택하고 농산·육수산 분류 유지',async()=>{
 for(const tab of ['pantry','planned']) {
  const {body,saved}=await load('ingredients',[],{search:`?tab=${tab}`,draft:{schemaVersion:1,selectedIngredientIds:[],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',activeInterestIds:[],checkedIngredientIds:[]}});
  const prefix=tab==='pantry'?'pantry':'ingredient';
  const tabs=all(body).filter(x=>x.id?.startsWith(`${prefix}-category-`));assert.deepEqual(tabs.map(x=>x.textContent),['제철','농산물','육·수산','기타','양념']);
  assert.deepEqual(tabs.map(x=>x.id),[`${prefix}-category--1`,`${prefix}-category-0`,`${prefix}-category-1`,`${prefix}-category-2`,`${prefix}-category-3`]);
  assert.ok(document.getElementById(`${prefix}-quick-rice`));
  await document.getElementById(`${prefix}-category-1`).click();
  assert.ok(document.getElementById(`${prefix}-quick-kelp`));
  await document.getElementById(`${prefix}-category--1`).click();
  const candidates=all(body).filter(x=>x.id?.startsWith(`${prefix}-quick-`));
  if(candidates.length){const id=candidates[0].id.slice(`${prefix}-quick-`.length);await candidates[0].click();const ids=tab==='pantry'?JSON.parse(saved.get('jmd_recipe_preferences_v1')).pantryIngredientIds:JSON.parse(saved.get('jmd_draft_v1')).selectedIngredientIds;assert.ok(ids.includes(id));}
 }
});

test('두 재료 탭에서 제철 열두 달을 바꾸어도 검색·선택·기존 메뉴를 유지',async()=>{
 const {seasonalIngredients,koreaMonth}=await import('../js/ingredient-browse.js');
 const ingredients=JSON.parse(await readFile(new URL('../data/ingredients.json',import.meta.url),'utf8'));
 const initial={schemaVersion:1,selectedIngredientIds:['potato'],activeInterestIds:['potato'],selectedRecipes:[{recipeId:'paik-qWbHSOplcvY',times:2,servings:3}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 for(const tab of ['pantry','planned']){
  const {body,saved}=await load('ingredients',[],{search:`?tab=${tab}`,pantry:['onion'],draft:initial});
  const prefix=tab==='pantry'?'pantry':'ingredient';
  assert.equal(document.getElementById(`${prefix}-category-0`).attrs['aria-pressed'],'true');
  assert.equal(find(body,node=>node.className==='ingredient-season-month').hidden,true);
  await document.getElementById(`${prefix}-ingredient-more`).click();
  assert.equal(all(body).filter(node=>node.id?.startsWith(`${prefix}-quick-`)).length,48);
  const input=document.getElementById(`${prefix}-search`);input.value='고추';await input.fire('input');
  const draftBefore=JSON.parse(saved.get('jmd_draft_v1')),preferencesBefore=JSON.parse(saved.get('jmd_recipe_preferences_v1'));
  await document.getElementById(`${prefix}-category--1`).click();
  let monthSelect=document.getElementById(`${prefix}-season-month`);
  const monthRow=find(body,node=>node.className==='ingredient-season-month');
  assert.equal(monthRow.hidden,false);assert.equal(monthSelect.tagName,'select');
  assert.equal(String(monthSelect.value),String(koreaMonth()));
  assert.deepEqual(monthSelect.children.map(option=>option.textContent),Array.from({length:12},(_,i)=>`${i+1}월`));
  assert.deepEqual(monthSelect.children.map(option=>String(option.value)),Array.from({length:12},(_,i)=>String(i+1)));
  const monthLabel=find(monthRow,node=>node.tagName==='label');
  assert.equal(monthLabel.textContent,'월 선택');assert.equal(monthLabel.attrs.htmlFor,monthSelect.id);
  const list=find(body,node=>node.className==='ingredient-list-panel');
  assert.ok(all(list).indexOf(find(list,node=>node.tagName==='h2'))<all(list).indexOf(monthSelect));
  assert.ok(all(list).indexOf(monthSelect)<all(list).indexOf(find(list,node=>node.className==='quick-sections')));
  const selectedIds=tab==='pantry'?preferencesBefore.pantryIngredientIds:draftBefore.selectedIngredientIds;
  for(let month=1;month<=12;month++){
   monthSelect=document.getElementById(`${prefix}-season-month`);monthSelect.value=String(month);await monthSelect.fire('change');
   const expected=seasonalIngredients(ingredients,month);
   const quick=all(body).filter(node=>node.id?.startsWith(`${prefix}-quick-`));
   assert.deepEqual(quick.map(node=>node.id.slice(`${prefix}-quick-`.length)),expected.items.filter(item=>!selectedIds.includes(item.id)).slice(0,24).map(item=>item.id),`${tab} ${month}월 재료 목록`);
   assert.equal(find(body,node=>node.className==='ingredient-current-category').textContent,`(제철 · ${month}월)`);
   assert.equal(find(list,node=>node.className==='ingredient-subcategories'),undefined);
   assert.equal(document.getElementById(`${prefix}-subcategories--1`),undefined);
   assert.equal(find(body,node=>node.className==='seasonal-heading'),undefined);
   assert.equal(input.value,'고추');assert.equal(document.getElementById(`${prefix}-results`).hidden,false);
   assert.deepEqual(JSON.parse(saved.get('jmd_draft_v1')),draftBefore);
   assert.deepEqual(JSON.parse(saved.get('jmd_recipe_preferences_v1')),preferencesBefore);
  }
  await document.getElementById(`${prefix}-category-0`).click();
  assert.equal(find(body,node=>node.className==='ingredient-season-month').hidden,true);
  assert.equal(find(body,node=>node.className==='ingredient-current-category').textContent,'(농산물 · 전체)');
  await document.getElementById(`${prefix}-category--1`).click();
  assert.equal(String(document.getElementById(`${prefix}-season-month`).value),'12');
  assert.equal(find(body,node=>node.className==='ingredient-current-category').textContent,'(제철 · 12월)');
 }
});


test('하위 분류는 전체 기본·세부 필터·전체 검색·선택 제외·더보기 동작을 보존',async()=>{
 const {body}=await load('ingredients',[],{search:'?tab=planned',draft:{schemaVersion:1,selectedIngredientIds:[],selectedRecipes:[],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]}});
 assert.equal(document.getElementById('ingredient-subcategory-0-0').attrs['aria-pressed'],'true');
 const quick=()=>all(body).filter(x=>x.id?.startsWith('ingredient-quick-'));
 assert.equal(quick()[0].textContent,'+ 양파');assert.equal(quick().length,24);
 await document.getElementById('ingredient-ingredient-more').click();assert.equal(quick().length,48);
 await document.getElementById('ingredient-subcategory-0-2').click();
 assert.ok(quick().some(x=>x.textContent==='+ 사과'));assert.equal(document.getElementById('ingredient-quick-onion'),undefined);
 const search=document.getElementById('ingredient-search');search.value='새우';await search.fire('input');assert.match(document.getElementById('ingredient-results').textContent,/새우/);
 await document.getElementById('ingredient-category-1').click();assert.equal(document.getElementById('ingredient-subcategory-1-0').attrs['aria-pressed'],'true');
 await document.getElementById('ingredient-subcategory-1-4').click();assert.ok(document.getElementById('ingredient-quick-egg'));
 await document.getElementById('ingredient-quick-egg').click();assert.equal(document.getElementById('ingredient-quick-egg'),undefined);
 await document.getElementById('ingredient-category--1').click();assert.equal(document.getElementById('ingredient-subcategories--1'),undefined);
 assert.equal(find(find(body,node=>node.className==='ingredient-list-panel'),node=>node.className==='ingredient-subcategories'),undefined);
});


test('설정 안내는 저장해도 실제 추천 방식을 바꾸지 않음',async()=>{
 const {body,saved}=await load('settings');
 const before=saved.get('jmd_draft_v1');
 assert.equal(all(body).filter(x=>x.tagName==='input'&&x.name==='mode').length,0);
 await document.getElementById('guide-mode-1').click();
 assert.match(document.getElementById('mode-guide-description').textContent,/두 재료가 모두/);
 assert.equal(saved.get('jmd_draft_v1'),before);
 await document.getElementById('guide-mode-0').click();
 assert.match(document.getElementById('mode-guide-description').textContent,/양파와 대파/);
 await find(body,x=>x.tagName==='form').fire('submit');
 assert.equal(JSON.parse(saved.get('jmd_settings_v1'))['기본 추천 방식'],'관심 재료 활용');
 assert.equal(JSON.parse(saved.get('jmd_draft_v1')).activeRecommendationMode,'관심 재료 활용');
});


test('설정에서 보유 편집은 변경 인원을 저장하고 펼친 선택 목록으로 이동',async()=>{
 const {body,saved}=await load('settings');
 const person=all(body).find(x=>x.tagName==='input'&&x.name==='servings'&&x.value===3);
 await person.fire('change');await document.getElementById('edit-pantry').click();
 assert.equal(JSON.parse(saved.get('jmd_settings_v1'))['기본 식사 인원'],3);
 assert.match(location.assigned,/ingredients.html\?tab=pantry&expand=pantry$/);
 let measure;
 globalThis.ResizeObserver=class {constructor(callback){measure=callback;}observe(){}disconnect(){}};
 try {
  const {body:picker}=await load('ingredients',[],{search:'?tab=pantry&expand=pantry',pantry:['onion','potato','carrot','enoki','salt','oil']});
  const chips=document.getElementById('pantry-selected-chips').children.filter(x=>!x.className.includes('selection-more'));
  chips.forEach((chip,index)=>{chip.offsetTop=Math.floor(index/2)*56;});measure();
  assert.equal(chips.filter(x=>!x.hidden).length,6);
  assert.equal(button(picker,'− 접기').getAttribute('aria-expanded'),'true');
  await button(picker,'− 접기').click();assert.equal(chips.filter(x=>!x.hidden).length,2);
 } finally {delete globalThis.ResizeObserver;}
});


test('장보기 제목 오른쪽 삭제는 일반·묶음 메뉴를 한번에 확인삭제하고 취소·다른메뉴 보존',async()=>{
 for(const id of ['squid-stir','mincook-blog-623']){
  const draft={schemaVersion:1,selectedIngredientIds:['onion'],activeInterestIds:['onion'],manualIngredientIds:['onion'],selectedRecipes:[{recipeId:id,times:2,servings:3},{recipeId:'potato-stir',times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
  const {body,saved}=await load('shopping-list',[],{draft});
  const trigger=document.getElementById(`remove-${id}`);
  assert.ok(trigger);assert.match(trigger.attrs['aria-label'],/전체 삭제$/);
  assert.equal(trigger.parent.className,'selected-item-heading');
  assert.equal(trigger.parent.children[0].className,'selected-name');
  assert.ok(!all(trigger.parent).some(n=>n.className==='counter'));
  const before=saved.get('jmd_draft_v1');
  await trigger.click();
  assert.equal(saved.get('jmd_draft_v1'),before);
  await button(find(body,n=>n.tagName==='dialog'),'취소').click();
  assert.equal(document.activeElement.id,`remove-${id}`);
  assert.equal(saved.get('jmd_draft_v1'),before);
  await trigger.click();await button(find(body,n=>n.tagName==='dialog'),'메뉴 삭제').click();
  const after=JSON.parse(saved.get('jmd_draft_v1'));
  assert.deepEqual(after.selectedRecipes,[{recipeId:'potato-stir',times:1,servings:2}]);
  assert.ok(after.selectedIngredientIds.includes('onion'));
  assert.equal(document.getElementById(`remove-${id}`),undefined);
  const restored=await load('shopping-list',[],{draft:after});
  assert.ok(document.getElementById('remove-potato-stir'));
  assert.ok(restored.body.textContent.includes('선택 메뉴 1개'));
 }
});

test('사과조림과 토스트2종은 각각 조절하고 이전 제조횟수·구성제외를 복원',async()=>{
 const id='paik-1vfJqpklDSI';
 const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:id,times:1,batchCount:2,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 let {body,saved}=await load('shopping-list',[],{draft});
 assert.match(body.textContent,/사과조림 & 토스트 & 프렌치토스트/);
 assert.ok(document.getElementById(`batch-minus-${id}-apple`));
 assert.equal(document.getElementById(`batch-minus-${id}-apple`).parent.children[1].textContent,'2회');
 await document.getElementById(`batch-minus-${id}-french-toast`).click();
 assert.ok(!find(body,n=>n.className==='ingredient-name'&&n.textContent==='우유'));
 assert.ok(find(body,n=>n.className==='ingredient-name'&&n.textContent==='식빵'));
 const next=JSON.parse(saved.get('jmd_draft_v1'));
 assert.equal(next.selectedRecipes[0].componentBatches['french-toast'],0);
 assert.equal(next.selectedRecipes[0].batchCount,2);
 ({body,saved}=await load('shopping-list',[],{draft:next}));
 assert.equal(document.getElementById(`batch-minus-${id}-french-toast`).disabled,true);
 assert.equal(document.getElementById(`batch-minus-${id}-apple`).parent.children[1].textContent,'2회');
 await document.getElementById(`batch-plus-${id}-french-toast`).click();
 assert.ok(find(body,n=>n.className==='ingredient-name'&&n.textContent==='우유'));
});

test('양지수육 인분은 유지하고 평양냉면만0회로 제외하며 보유재료는 항상 바로 표시',async()=>{
 const id='mincook-blog-442',pantry=['mfds-ingredient-4ef9b7d8ecdb','hot-pepper','mincook-ingredient-50a639c9a140'];
 const draft={schemaVersion:1,selectedIngredientIds:[],activeInterestIds:[],selectedRecipes:[{recipeId:id,times:1,servings:2}],activeRecommendationMode:'추가 구매 최소',checkedIngredientIds:[]};
 let {body,saved}=await load('shopping-list',[],{draft,pantry});
 assert.match(body.textContent,/양지수육 & 평양냉면/);assert.match(body.textContent,/양지수육 12인분/);
 assert.equal(document.getElementById('owned-shopping-summary').textContent,'우리 집 재료 3종');
 const owned=find(body,n=>n.className.includes('owned-disclosure'));
 assert.equal(owned.tagName,'section');assert.ok(!all(owned).some(n=>n.tagName==='summary'));
 for(const ingredientId of pantry)assert.ok(owned.contains(document.getElementById(`ingredient-detail-${ingredientId}`)));
 assert.ok(!body.textContent.includes('필요량 확인'));
 await document.getElementById(`batch-minus-${id}-cold-noodles`).click();
 const next=JSON.parse(saved.get('jmd_draft_v1'));
 assert.equal(next.selectedRecipes[0].servings,2);assert.equal(next.selectedRecipes[0].componentBatches['cold-noodles'],0);
 ({body,saved}=await load('shopping-list',[],{draft:next,pantry}));
 assert.equal(document.getElementById(`batch-minus-${id}-cold-noodles`).disabled,true);
 assert.equal(find(body,n=>n.className.includes('owned-disclosure')).tagName,'section');
 assert.ok(!find(body,n=>n.className==='ingredient-name'&&n.textContent==='메밀면'));
});

test('고른 재료의 결과가 없으면 위 안내와 결과 상태를 갱신하고 검색과 구분',async()=>{
 const recipes=JSON.parse(await readFile(new URL('../data/recipes.json',import.meta.url),'utf8'));
 const {body}=await load('recipes',recipes.map(r=>r.id),{draft:{schemaVersion:1,selectedIngredientIds:['onion'],activeInterestIds:['onion'],selectedRecipes:[],activeRecommendationMode:'관심 재료 활용',checkedIngredientIds:[]}});
 assert.match(body.textContent,/재료를 줄이거나 음식 종류를 바꿔 보세요/);
 assert.equal(document.getElementById('menu-results').textContent,'선택한 재료를 모두 활용한 추천 메뉴가 없어요.재료를 줄이거나 음식 종류를 바꿔 보세요.');
 await searchMenus('김치찌개');
 assert.equal(document.getElementById('recommendation-filters').hidden,true);
 assert.ok(menuCards().length);
 await document.getElementById('clear-menu-search').click();
 assert.match(document.getElementById('menu-results').textContent,/선택한 재료를 모두 활용한 추천 메뉴가 없어요/);
});
