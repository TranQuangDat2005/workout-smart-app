import { GoalType, ProfileInput } from '../desktop/profile';

export type FoodProvenance = 'seed' | 'custom' | 'verified' | 'legacy';
export type DietType = 'omnivore' | 'vegetarian' | 'vegan';
export type FoodUnit = 'serving' | 'ml';

export interface FoodConversion { unit:FoodUnit; gramsPerUnit:number; label:string }
export interface FoodItem {
  id:string; name:string; calories:number; protein:number; carbs:number; fat:number;
  provenance?:FoodProvenance; verified?:boolean; allergens?:string[];
  dietaryTags?:Exclude<DietType,'omnivore'>[]; conversions?:FoodConversion[]; archivedAt?:string;
}
export interface MealEntry { foodId:string; grams:number; inputAmount?:number; inputUnit?:'g'|FoodUnit }
export interface MacroSummary { calories:number; protein:number; carbs:number; fat:number }
export interface MealLog {
  id:string; date:string; mealNumber:number; entries:MealEntry[]; createdAt:string;
  status?:'planned'|'eaten'; planId?:string; eatenAt?:string; nutritionSnapshot?:MacroSummary;
}
export interface BodyMetric { id:string; weightKg:number; bodyFatPct?:number; waistCm?:number; recordedAt:string }
export interface NutritionPolicy { allergens:string[]; diet:DietType }
export interface NutritionState { foods:FoodItem[]; meals:MealLog[]; metrics:BodyMetric[]; policy?:NutritionPolicy }

export const DEFAULT_NUTRITION_POLICY:NutritionPolicy={allergens:[],diet:'omnivore'};
export const SEED_FOODS:FoodItem[]=[
  {id:'rice',name:'Cơm trắng',calories:130,protein:2.7,carbs:28.2,fat:0.3,provenance:'seed',verified:true,allergens:[],dietaryTags:['vegetarian','vegan']},
  {id:'chicken-breast',name:'Ức gà chín',calories:165,protein:31,carbs:0,fat:3.6,provenance:'seed',verified:true,allergens:[],dietaryTags:[]},
  {id:'egg',name:'Trứng gà',calories:143,protein:12.6,carbs:0.7,fat:9.5,provenance:'seed',verified:true,allergens:['egg'],dietaryTags:['vegetarian'],conversions:[{unit:'serving',gramsPerUnit:50,label:'quả'}]},
  {id:'banana',name:'Chuối',calories:89,protein:1.1,carbs:22.8,fat:0.3,provenance:'seed',verified:true,allergens:[],dietaryTags:['vegetarian','vegan'],conversions:[{unit:'serving',gramsPerUnit:118,label:'quả vừa'}]},
  {id:'tofu',name:'Đậu phụ',calories:76,protein:8,carbs:1.9,fat:4.8,provenance:'seed',verified:true,allergens:['soy'],dietaryTags:['vegetarian','vegan']},
  {id:'sweet-potato',name:'Khoai lang',calories:86,protein:1.6,carbs:20.1,fat:0.1,provenance:'seed',verified:true,allergens:[],dietaryTags:['vegetarian','vegan']},
];

const factors={sedentary:1.2,light:1.375,moderate:1.55,active:1.725,very_active:1.9} as const;
export function missingTdeeFields(profile:ProfileInput,weight?:number):string[]{const missing:string[]=[];if(!profile.age)missing.push('tuổi');if(!profile.sex)missing.push('giới tính');if(!profile.heightCm)missing.push('chiều cao');if(!(weight??profile.weightKg))missing.push('cân nặng');if(!profile.activityLevel)missing.push('mức vận động');return missing}
export function bmr(profile:ProfileInput,weight=profile.weightKg):number {const missing=missingTdeeFields(profile,weight);if(missing.length)throw new Error(`Thiếu ${missing.join(', ')}`);return 10*weight!+6.25*profile.heightCm!-5*profile.age!+(profile.sex==='male'?5:-161)}
export function tdee(profile:ProfileInput,weight=profile.weightKg):number{return Math.round(bmr(profile,weight)*factors[profile.activityLevel!])}
export function suggestionRange(goal:GoalType,total:number):[number,number]{if(goal==='maintain'||goal==='endurance')return [0,0];const low=Math.round(Math.min(total*.1,500)/25)*25;const high=Math.round(Math.min(total*.2,750)/25)*25;return goal==='weight_loss'?[-high,-low]:[low,high]}
export function calorieTarget(profile:ProfileInput,weight=profile.weightKg):number|undefined {if(profile.calorieStrategy!=='custom'||profile.customCalorieAdjustment===undefined)return undefined;return Math.round(tdee(profile,weight)+profile.customCalorieAdjustment)}
export function macroTargets(target:number,weight:number):MacroSummary {const protein=Math.round(weight*1.6*10)/10;const fat=Math.round((target*.25/9)*10)/10;const carbs=Math.max(0,Math.round(((target-protein*4-fat*9)/4)*10)/10);return {calories:target,protein,carbs,fat}}
export function entryNutrition(food:FoodItem,grams:number):MacroSummary {if(!Number.isFinite(grams)||grams<=0)throw new Error('Khẩu phần phải lớn hơn 0');const ratio=grams/100;return {calories:food.calories*ratio,protein:food.protein*ratio,carbs:food.carbs*ratio,fat:food.fat*ratio}}
export function mealNutrition(meal:MealLog,foods:FoodItem[]):MacroSummary{return meal.entries.reduce((sum,e)=>{const food=foods.find(f=>f.id===e.foodId);if(!food)throw new Error('Không tìm thấy thực phẩm');const n=entryNutrition(food,e.grams);return {calories:sum.calories+n.calories,protein:sum.protein+n.protein,carbs:sum.carbs+n.carbs,fat:sum.fat+n.fat}},{calories:0,protein:0,carbs:0,fat:0})}
export function latestWeight(state:NutritionState,fallback?:number):number|undefined{return [...state.metrics].sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt))[0]?.weightKg??fallback}

function validateFood(food:FoodItem):void {
  if(!food.name.trim()||food.name.trim().length>160)throw new Error('Tên thực phẩm không hợp lệ');
  if([food.calories,food.protein,food.carbs,food.fat].some(value=>!Number.isFinite(value)||value<0))throw new Error('Nutrition trên 100g không hợp lệ');
  if(food.conversions?.some(item=>!Number.isFinite(item.gramsPerUnit)||item.gramsPerUnit<=0||!item.label.trim()))throw new Error('Quy đổi đơn vị không hợp lệ');
}
export function createCustomFood(state:NutritionState,food:FoodItem):NutritionState {
  validateFood(food);
  if(state.foods.some(item=>item.name.trim().toLocaleLowerCase('vi')===food.name.trim().toLocaleLowerCase('vi')))throw new Error('Tên thực phẩm đã tồn tại');
  return {...state,foods:[...state.foods,{...food,name:food.name.trim(),provenance:'custom'}]};
}
export function updateCustomFood(state:NutritionState,id:string,changes:Partial<FoodItem>):NutritionState {
  const current=state.foods.find(item=>item.id===id);if(!current)throw new Error('Không tìm thấy thực phẩm');if(current.provenance==='seed')throw new Error('Không thể sửa thực phẩm seed');
  const next={...current,...changes,id,provenance:current.provenance};validateFood(next);
  if(state.foods.some(item=>item.id!==id&&item.name.trim().toLocaleLowerCase('vi')===next.name.trim().toLocaleLowerCase('vi')))throw new Error('Tên thực phẩm đã tồn tại');
  return {...state,foods:state.foods.map(item=>item.id===id?next:item)};
}
export function archiveCustomFood(state:NutritionState,id:string,now=new Date()):NutritionState {
  const current=state.foods.find(item=>item.id===id);if(!current)throw new Error('Không tìm thấy thực phẩm');if(current.provenance==='seed')throw new Error('Không thể lưu trữ thực phẩm seed');
  return {...state,foods:state.foods.map(item=>item.id===id?{...item,archivedAt:now.toISOString()}:item)};
}
export function gramsFromUnit(food:FoodItem,amount:number,unit:'g'|FoodUnit):number {
  if(!Number.isFinite(amount)||amount<=0)throw new Error('Khẩu phần phải lớn hơn 0');if(unit==='g')return amount;
  const conversion=food.conversions?.find(item=>item.unit===unit);if(!conversion)throw new Error('Thực phẩm chưa có quy đổi đơn vị này');return amount*conversion.gramsPerUnit;
}
export function foodPolicyStatus(food:FoodItem,policy:NutritionPolicy):'allowed'|'blocked'|'needs_input' {
  if(food.verified!==true||!food.allergens||!food.dietaryTags)return 'needs_input';if(food.allergens.some(value=>policy.allergens.includes(value)))return 'blocked';
  if(policy.diet!=='omnivore'&&!food.dietaryTags.includes(policy.diet))return 'blocked';return 'allowed';
}
export function markMealEaten(meal:MealLog,foods:FoodItem[],eatenAt=new Date()):MealLog {
  if(meal.status==='eaten')return meal;return {...meal,status:'eaten',eatenAt:eatenAt.toISOString(),nutritionSnapshot:mealNutrition(meal,foods)};
}
