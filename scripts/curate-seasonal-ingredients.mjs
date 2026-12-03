// Publish checked month/ingredient facts without inferring missing seasons.
import {readFile,writeFile} from 'node:fs/promises';

const review=JSON.parse(await readFile('data/source/seasonal-ingredients-review.json','utf8'));
const ingredients=JSON.parse(await readFile('data/ingredients.json','utf8'));
const names=new Set(ingredients.map(ingredient=>ingredient.name));
if(review.status!=='complete'||!Array.isArray(review.records)||!review.records.length)throw Error('제철 자료 검토를 확인해 주세요.');
for(const record of review.records){
 if(!Array.isArray(record.months)||!record.months.length||new Set(record.months).size!==record.months.length||record.months.some(month=>!Number.isInteger(month)||month<1||month>12)||!Array.isArray(record.names)||!record.names.length||new Set(record.names).size!==record.names.length||record.names.some(name=>!names.has(name))||!['농산물','수산물'].includes(record.group)||typeof record.sourceName!=='string'||!record.sourceName.trim()||new URL(record.source).protocol!=='https:')throw Error('제철 재료의 월·재료명·출처를 확인해 주세요.');
}
for(let month=1;month<=12;month++)for(const group of ['농산물','수산물']){
 if(!review.records.some(record=>record.group===group&&record.months.includes(month)))throw Error(`${month}월 ${group} 제철 자료를 확인해 주세요.`);
}
const records=review.records.map(({months,names,source,sourceName})=>({months,names,source,sourceName}));
const output='// Checked Korean seasonal ingredients. Source review: data/source/seasonal-ingredients-review.json\nexport const SEASONAL_RECORDS='+JSON.stringify(records,null,2)+';\n';
const file='js/seasonal-ingredients.js';
if(process.argv.includes('--check')){
 if((await readFile(file,'utf8')).replace(/\r\n/g,'\n')!==output)throw Error('제철 검토 기록과 공개 자료가 달라요.');
}else await writeFile(file,output);
console.log(JSON.stringify({records:records.length,months:Array.from({length:12},(_,index)=>({month:index+1,ingredients:new Set(records.filter(record=>record.months.includes(index+1)).flatMap(record=>record.names)).size}))}));
