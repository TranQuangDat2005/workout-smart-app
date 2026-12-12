import { readItem } from '../account/storage';
import { DEFAULT_NUTRITION_POLICY, NutritionState, SEED_FOODS } from '../domain/nutrition';
import { persistDocument } from './documentStore';

const KEY='workoutsmart.web.nutrition.v1';
const initial=():NutritionState=>({foods:SEED_FOODS,meals:[],metrics:[],policy:DEFAULT_NUTRITION_POLICY});

export function loadNutrition():NutritionState {
  try {
    const value:unknown=JSON.parse(readItem(KEY)??'null');
    if(!value||typeof value!=='object')return initial();
    const candidate=value as Partial<NutritionState>;
    if(!Array.isArray(candidate.foods)||!Array.isArray(candidate.meals)||!Array.isArray(candidate.metrics))return initial();
    const seedById=new Map(SEED_FOODS.map(food=>[food.id,food]));
    return {
      ...candidate,
      foods:candidate.foods.map(food=>seedById.has(food.id)?{...food,...seedById.get(food.id)}:{...food,provenance:food.provenance??'legacy'}),
      meals:candidate.meals,
      metrics:candidate.metrics,
      policy:candidate.policy??DEFAULT_NUTRITION_POLICY,
    };
  }catch{return initial();}
}

export async function saveNutrition(state:NutritionState):Promise<NutritionState> {
  return persistDocument('nutrition',1,state);
}
