import { readItem, writeItems } from '../account/storage';
import { listFoodReferences } from './foodReferenceStore';
import { adjustPantry025, listPantry025 } from './pantry025';

export interface TargetRevision025 { id:string;effectiveLocalDate:string;timezone:string;sequence:number;tdeeMcal:string;adjustmentMcal:string;targetMcal:string;pBp:number;cBp:number;fBp:number;proteinMg:string;carbMg:string;fatMg:string;feature024Ref:string;confirmedAt:string }
export interface Component025 { componentId:string;foodId:string;foodVersion:number;foodName:string;plannedMg:string;proteinMg:string;carbMg:string;fatMg:string;energyMcal:string }
export interface Meal025 { mealId:string;label:string;sortOrder:number;state:'Planned'|'Completed'|'Skipped';revision:number;components:Component025[] }
export interface Plan025 { planId:string;localDate:string;timezone:string;state:string;revision:number;meals:Meal025[] }
export interface Summary025 { localDate:string;targetEnergyMcal:string;plannedEnergyMcal:string;eatenEnergyMcal:string;remainingEnergyMcal:string;overEnergyMcal:string;forecastEnergyMcal:string;proteinMg:string;carbMg:string;fatMg:string }
export interface Daily025 { localDate:string;plan:Plan025|null;target:TargetRevision025|null;summary:Summary025 }
export interface Mutation025 { operationId:string;idempotencyKey:string;payloadVersion:1 }
export interface SaveMeal025 {planId?:string;planExpectedRevision?:number;mealId?:string;mealExpectedRevision?:number;localDate:string;timezone:string;label:string;sortOrder:number;components:Array<{componentId?:string;foodId:string;plannedMg:string}>;policy:{diet:'omnivore'|'vegetarian'|'vegan';blockedAllergens:string[]};mutation:Mutation025}
export interface Record025 {streamId:string;mealId?:string;localDate:string;timezone:string;eventType:'Recorded'|'Corrected'|'Reversed';replacesEventId?:string;components:Array<{componentId?:string;plannedComponentId?:string;foodId:string;actualMg:string;source:'Pantry'|'External'|'Other';classification:'matched'|'partial'|'replacement'|'additional'|'unplanned';note?:string}>;note?:string;mutation:Mutation025}
export interface ConsumptionResult025 {eventId:string;streamId:string;sequence:number;eventType:string;localDate:string;summary:Summary025}
export interface ConsumptionHistory025 {eventId:string;streamId:string;sequence:number;mealId?:string;eventType:string;replacesEventId?:string;effective:boolean;components:Array<{plannedComponentId?:string;foodId:string;foodName:string;actualMg:string;source:'Pantry'|'External'|'Other';classification:string}>}
export interface PreviewComponent025 {foodId:string;foodName:string;plannedMg:string;energyMcal:string;availableMg:string;shortageMg:string}
export interface PreviewDay025 {localDate:string;status:'ready'|'shortage'|'needs_input';components:PreviewComponent025[];shortageEnergyMcal:string}
export interface PlanPreview025 {days:PreviewDay025[];warnings:string[]}

type TauriWindow=Window&{__TAURI__?:{core?:{invoke<T>(command:string,args?:unknown):Promise<T>}}};
const key='workoutsmart.web.feature025.meals.v1';
interface FallbackStream{eventId:string;sequence:number;mealId?:string;date:string;component?:Record025['components'][number];reversed:boolean}
interface FallbackState{plans:Record<string,Plan025>;targets:TargetRevision025[];streams:Record<string,FallbackStream>}
const emptyState=():FallbackState=>({plans:{},targets:[],streams:{}});
function invoke<T>(command:string,args?:unknown):Promise<T>|undefined{return(window as TauriWindow).__TAURI__?.core?.invoke<T>(command,args)}
function load():FallbackState{try{return JSON.parse(readItem(key)??'')as FallbackState}catch{return emptyState()}}
function save(state:FallbackState, staged:Record<string,string>={}){return writeItems({...staged,[key]:JSON.stringify(state)})}
function scale(value:string,mass:string):string{return(BigInt(value)*BigInt(mass)/100000n).toString()}
function effectiveTarget(state:FallbackState,date:string){return [...state.targets].filter(t=>t.effectiveLocalDate<=date).sort((a,b)=>b.effectiveLocalDate.localeCompare(a.effectiveLocalDate)||b.sequence-a.sequence)[0]??null}
function summarize(state:FallbackState,date:string):Summary025{const target=effectiveTarget(state,date);let planned=0n,eaten=0n,p=0n,c=0n,f=0n;for(const meal of state.plans[date]?.meals??[])if(meal.state==='Planned')for(const component of meal.components)planned+=BigInt(component.energyMcal);for(const stream of Object.values(state.streams))if(stream.date===date&&!stream.reversed&&stream.component){const plan=state.plans[date];const component=plan?.meals.flatMap(m=>m.components).find(item=>item.componentId===stream.component?.plannedComponentId);if(component){const energy=BigInt(component.energyMcal)*BigInt(stream.component.actualMg)/BigInt(component.plannedMg);eaten+=energy;p+=BigInt(component.proteinMg)*BigInt(stream.component.actualMg)/BigInt(component.plannedMg);c+=BigInt(component.carbMg)*BigInt(stream.component.actualMg)/BigInt(component.plannedMg);f+=BigInt(component.fatMg)*BigInt(stream.component.actualMg)/BigInt(component.plannedMg);planned=planned>energy?planned-energy:0n;}}
  const targetEnergy=BigInt(target?.targetMcal??'0');return{localDate:date,targetEnergyMcal:targetEnergy.toString(),plannedEnergyMcal:planned.toString(),eatenEnergyMcal:eaten.toString(),remainingEnergyMcal:(targetEnergy>eaten?targetEnergy-eaten:0n).toString(),overEnergyMcal:(eaten>targetEnergy?eaten-targetEnergy:0n).toString(),forecastEnergyMcal:(eaten+planned).toString(),proteinMg:p.toString(),carbMg:c.toString(),fatMg:f.toString()}}

export async function getDaily025(localDate:string):Promise<Daily025>{const native=invoke<Daily025>('f025_get_daily',{localDate});if(native)return native;const state=load();return{localDate,plan:state.plans[localDate]??null,target:effectiveTarget(state,localDate),summary:summarize(state,localDate)}}
export async function getPeriod025(from:string,to:string):Promise<Summary025[]>{const native=invoke<Summary025[]>('f025_get_period',{from,to});if(native)return native;const state=load();return Object.keys(state.plans).filter(date=>date>=from&&date<=to).sort().map(date=>summarize(state,date))}
export async function getConsumptionHistory025(localDate:string):Promise<ConsumptionHistory025[]>{const native=invoke<ConsumptionHistory025[]>('f025_get_consumption_history',{localDate});if(native)return native;return Object.entries(load().streams).filter(([,stream])=>stream.date===localDate).map(([streamId,stream])=>({eventId:stream.eventId,streamId,sequence:stream.sequence,mealId:stream.mealId,eventType:stream.reversed?'Reversed':'Recorded',effective:true,components:stream.component?[{plannedComponentId:stream.component.plannedComponentId,foodId:stream.component.foodId,foodName:'FoodReference',actualMg:stream.component.actualMg,source:stream.component.source,classification:stream.component.classification}]:[]}))}
export async function getTarget025(localDate:string):Promise<TargetRevision025|null>{return invoke<TargetRevision025|null>('f025_get_target',{localDate})??Promise.resolve(effectiveTarget(load(),localDate))}
export async function previewPlan025(input:{startDate:string;dayCount:number;targetMcal:string}):Promise<PlanPreview025>{
  if(!Number.isInteger(input.dayCount)||input.dayCount<1||input.dayCount>14)throw new Error('Số ngày phải từ 1 đến 14');
  const native=invoke<PlanPreview025>('f025_preview_plan',{input}); if(native)return native;
  const foods=(await listFoodReferences()).filter(food=>food.verification==='verified'&&BigInt(food.nutritionPer100g.energyMcal??'0')>0n&&food.conversions.some(item=>item.unitCode==='serving'&&item.verification==='verified'&&BigInt(item.mgPerUnit)>0n));
  const dateAt=(offset:number)=>{const day=new Date(`${input.startDate}T12:00:00`);day.setDate(day.getDate()+offset);return day.toISOString().slice(0,10)};
  if(!foods.length)return{days:Array.from({length:input.dayCount},(_,offset)=>({localDate:dateAt(offset),status:'needs_input',components:[],shortageEnergyMcal:input.targetMcal})),warnings:['Cần bổ sung khối lượng mỗi khẩu phần đã xác minh trong Dữ liệu thực phẩm']};
  const pantry=await listPantry025(); const reserved=new Map<string,bigint>(); const target=BigInt(input.targetMcal);
  const days:PreviewDay025[]=Array.from({length:input.dayCount},(_,offset)=>{
    let delivered=0n; let hasStockShortage=false; const components:PreviewComponent025[]=[];
    for(const food of foods){
      if(delivered>=target)break;
      const serving=BigInt(food.conversions.find(item=>item.unitCode==='serving'&&item.verification==='verified')!.mgPerUnit);
      const energy100=BigInt(food.nutritionPer100g.energyMcal??'0'); const stock=BigInt(pantry.find(item=>item.foodId===food.foodId)?.stockMg??'0');
      const used=reserved.get(food.foodId)??0n; const remaining=stock>used?stock-used:0n; const allocated=serving<remaining?serving:remaining; const shortage=serving-allocated;
      reserved.set(food.foodId,used+allocated); hasStockShortage ||= shortage>0n; const servingEnergy=energy100*serving/100000n; delivered+=energy100*allocated/100000n;
      components.push({foodId:food.foodId,foodName:food.name,plannedMg:serving.toString(),energyMcal:servingEnergy.toString(),availableMg:allocated.toString(),shortageMg:shortage.toString()});
    }
    return{localDate:dateAt(offset),status:hasStockShortage||delivered<target?'shortage':'ready',components,shortageEnergyMcal:(target>delivered?target-delivered:0n).toString()};
  });
  return{days,warnings:[]};
}
function validateRatios(input: Pick<TargetRevision025,'pBp'|'cBp'|'fBp'>) {
  if(![input.pBp,input.cBp,input.fBp].every(n=>Number.isInteger(n)&&n>=0&&n<=10000)||input.pBp+input.cBp+input.fBp!==10000)throw new Error('Tỷ lệ P/C/F phải có tổng 100%');
}

export async function setTarget025(input:{effectiveLocalDate:string;timezone:string;tdeeMcal:string;adjustmentMcal:string;pBp:number;cBp:number;fBp:number;feature024Ref:string;confirmedAt:string;operationId:string;idempotencyKey:string;payloadVersion:1}):Promise<TargetRevision025>{
  validateRatios(input);
  const native=invoke<TargetRevision025>('f025_set_target',{input});if(native)return native;
  const {result,documents}=targetDocuments(input);
  await writeItems(documents);
  return result;
}

export function targetDocuments(input:Parameters<typeof setTarget025>[0]){
  validateRatios(input);const state=load();const target=(BigInt(input.tdeeMcal)+BigInt(input.adjustmentMcal));if(target<=0n)throw new Error('Mục tiêu năng lượng không hợp lệ');const sequence=state.targets.filter(item=>item.effectiveLocalDate===input.effectiveLocalDate).length+1;const result:TargetRevision025={id:crypto.randomUUID(),effectiveLocalDate:input.effectiveLocalDate,timezone:input.timezone,sequence,tdeeMcal:input.tdeeMcal,adjustmentMcal:input.adjustmentMcal,targetMcal:target.toString(),pBp:input.pBp,cBp:input.cBp,fBp:input.fBp,proteinMg:(target*BigInt(input.pBp)/10000n/4n).toString(),carbMg:(target*BigInt(input.cBp)/10000n/4n).toString(),fatMg:(target*BigInt(input.fBp)/10000n/9n).toString(),feature024Ref:input.feature024Ref,confirmedAt:input.confirmedAt};state.targets.push(result);return {result,documents:{[key]:JSON.stringify(state)}}}

export async function saveMeal025(input:SaveMeal025):Promise<Plan025>{const native=invoke<Plan025>('f025_save_meal',{input});if(native)return native;const state=load();const foods=await listFoodReferences();const current=state.plans[input.localDate];if((current?.revision??undefined)!==input.planExpectedRevision)throw new Error('Daily plan đã thay đổi');const components:Component025[]=input.components.map(component=>{const food=foods.find(item=>item.foodId===component.foodId);if(!food||food.verification!=='verified')throw new Error('Cần bổ sung dữ liệu dinh dưỡng');return{componentId:component.componentId??crypto.randomUUID(),foodId:food.foodId,foodVersion:food.version,foodName:food.name,plannedMg:component.plannedMg,proteinMg:scale(food.nutritionPer100g.proteinMg??'0',component.plannedMg),carbMg:scale(food.nutritionPer100g.carbMg??'0',component.plannedMg),fatMg:scale(food.nutritionPer100g.fatMg??'0',component.plannedMg),energyMcal:scale(food.nutritionPer100g.energyMcal??'0',component.plannedMg)}});const mealId=input.mealId??crypto.randomUUID();const oldMeal=current?.meals.find(meal=>meal.mealId===mealId);if((oldMeal?.revision??undefined)!==input.mealExpectedRevision)throw new Error('Bữa ăn đã thay đổi');const meal:Meal025={mealId,label:input.label,sortOrder:input.sortOrder,state:oldMeal?.state??'Planned',revision:(oldMeal?.revision??0)+1,components};const plan:Plan025={planId:current?.planId??input.planId??crypto.randomUUID(),localDate:input.localDate,timezone:input.timezone,state:'Active',revision:(current?.revision??0)+1,meals:[...(current?.meals??[]).filter(item=>item.mealId!==mealId),meal].sort((a,b)=>a.sortOrder-b.sortOrder)};state.plans[input.localDate]=plan;await save(state);return plan}

export async function recordConsumption025(input:Record025):Promise<ConsumptionResult025>{const native=invoke<ConsumptionResult025>('f025_record_consumption',{input});if(native)return native;const state=load();const staged:Record<string,string>={};const old=state.streams[input.streamId];if(input.eventType==='Recorded'&&old)throw new Error('Consumption stream đã tồn tại');if(input.eventType!=='Recorded'&&old?.eventId!==input.replacesEventId)throw new Error('Consumption event không còn hiệu lực');if(old?.component?.source==='Pantry'){const item=(await listPantry025(staged)).find(value=>value.foodId===old.component?.foodId);if(!item)throw new Error('Không tìm thấy tồn kho');const op=crypto.randomUUID();await adjustPantry025({itemId:item.itemId,foodId:item.foodId,deltaMg:old.component.actualMg,expectedRevision:item.revision,operationId:op,idempotencyKey:`undo:${op}`,payloadVersion:1},staged);}
  const component=input.components[0];if(component?.source==='Pantry'){const item=(await listPantry025(staged)).find(value=>value.foodId===component.foodId);if(!item)throw new Error('Không đủ tồn kho');const op=crypto.randomUUID();await adjustPantry025({itemId:item.itemId,foodId:item.foodId,deltaMg:`-${component.actualMg}`,expectedRevision:item.revision,operationId:op,idempotencyKey:`consume:${op}`,payloadVersion:1},staged);}
  const eventId=crypto.randomUUID();state.streams[input.streamId]={eventId,sequence:(old?.sequence??0)+1,mealId:input.mealId,date:input.localDate,component,reversed:input.eventType==='Reversed'};await save(state,staged);return{eventId,streamId:input.streamId,sequence:(old?.sequence??0)+1,eventType:input.eventType,localDate:input.localDate,summary:summarize(state,input.localDate)}}

export async function setMealState025(input:{mealId:string;expectedRevision:number;toState:'Completed'|'Skipped'|'Planned';mutation:Mutation025}):Promise<Meal025>{const native=invoke<Meal025>('f025_set_meal_state',{input});if(native)return native;const state=load();const plan=Object.values(state.plans).find(item=>item.meals.some(meal=>meal.mealId===input.mealId));const meal=plan?.meals.find(item=>item.mealId===input.mealId);if(!plan||!meal||meal.revision!==input.expectedRevision)throw new Error('Bữa ăn đã thay đổi');if(input.toState==='Skipped'&&Object.values(state.streams).some(stream=>stream.mealId===meal.mealId&&!stream.reversed))throw new Error('Không thể bỏ qua bữa đã ghi ăn');const next={...meal,state:input.toState,revision:meal.revision+1};plan.meals=plan.meals.map(item=>item.mealId===meal.mealId?next:item);await save(state);return next}
