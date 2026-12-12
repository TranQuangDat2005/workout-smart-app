import { archiveCustomFood, bmr, calorieTarget, createCustomFood, entryNutrition, foodPolicyStatus, gramsFromUnit, macroTargets, markMealEaten, mealNutrition, missingTdeeFields, suggestionRange, updateCustomFood } from './nutrition';
const profile={displayName:'Đạt',age:30,heightCm:170,weightKg:70,sex:'male' as const,activityLevel:'moderate' as const,goalType:'weight_loss' as const,timezone:'Asia/Ho_Chi_Minh'};
test('calculates Mifflin-St Jeor and reports missing fields',()=>{expect(bmr(profile)).toBe(1617.5);expect(missingTdeeFields({...profile,age:undefined})).toContain('tuổi')});
test('does not apply a suggested target automatically',()=>{expect(calorieTarget({...profile,calorieStrategy:'suggested'})).toBeUndefined();const range=suggestionRange('weight_loss',2500);expect(range[0]).toBeLessThan(range[1]);expect(range[1]).toBeLessThan(0)});
test('uses a confirmed custom adjustment without fixed preset',()=>expect(calorieTarget({...profile,calorieStrategy:'custom',customCalorieAdjustment:-275})).toBe(2232));
test('keeps macro calories consistent',()=>{const m=macroTargets(2200,70);expect(Math.round(m.protein*4+m.carbs*4+m.fat*9)).toBeCloseTo(2200,0)});
test('calculates a multi-item meal by grams',()=>{const foods=[{id:'a',name:'A',calories:100,protein:10,carbs:5,fat:2},{id:'b',name:'B',calories:200,protein:20,carbs:10,fat:4}];const n=mealNutrition({id:'m',date:'2026-01-01',mealNumber:1,createdAt:'x',entries:[{foodId:'a',grams:50},{foodId:'b',grams:100}]},foods);expect(n.calories).toBe(250);expect(()=>entryNutrition(foods[0],0)).toThrow()});

test('creates updates and archives custom foods while protecting seed foods',()=>{
  const initial={foods:[{id:'seed',name:'Cơm',calories:130,protein:2,carbs:28,fat:.3,provenance:'seed' as const}],meals:[],metrics:[]};
  const created=createCustomFood(initial,{id:'custom',name:'Sữa hạt',calories:50,protein:2,carbs:6,fat:2,verified:false,allergens:[],dietaryTags:['vegetarian','vegan']});
  expect(created.foods[1].provenance).toBe('custom');
  const updated=updateCustomFood(created,'custom',{calories:55,verified:true});
  expect(updated.foods[1]).toMatchObject({calories:55,verified:true});
  expect(archiveCustomFood(updated,'custom',new Date('2026-11-22T00:00:00Z')).foods[1].archivedAt).toBe('2026-11-22T00:00:00.000Z');
  expect(()=>updateCustomFood(created,'seed',{name:'Khác'})).toThrow('seed');
});

test('uses only explicit per-food conversions and enforces diet/allergen metadata',()=>{
  const egg={id:'egg',name:'Trứng',calories:143,protein:12.6,carbs:.7,fat:9.5,verified:true,allergens:['egg'],dietaryTags:['vegetarian' as const],conversions:[{unit:'serving' as const,gramsPerUnit:50,label:'quả'}]};
  expect(gramsFromUnit(egg,2,'serving')).toBe(100);
  expect(()=>gramsFromUnit({...egg,conversions:undefined},1,'serving')).toThrow('chưa có quy đổi');
  expect(foodPolicyStatus(egg,{allergens:['egg'],diet:'omnivore'})).toBe('blocked');
  expect(foodPolicyStatus(egg,{allergens:[],diet:'vegan'})).toBe('blocked');
  expect(foodPolicyStatus({...egg,allergens:undefined},{allergens:[],diet:'omnivore'})).toBe('needs_input');
});

test('marks a planned meal eaten once with a deterministic nutrition snapshot',()=>{
  const foods=[{id:'rice',name:'Cơm',calories:100,protein:2,carbs:20,fat:0,verified:true,allergens:[],dietaryTags:['vegetarian' as const,'vegan' as const]}];
  const planned={id:'meal',date:'2026-11-22',mealNumber:1,createdAt:'x',status:'planned' as const,planId:'plan',entries:[{foodId:'rice',grams:150}]};
  const eaten=markMealEaten(planned,foods,new Date('2026-11-22T01:00:00Z'));
  expect(eaten).toMatchObject({id:'meal',planId:'plan',status:'eaten',nutritionSnapshot:{calories:150}});
  expect(markMealEaten(eaten,foods,new Date('2026-11-22T02:00:00Z'))).toBe(eaten);
});
