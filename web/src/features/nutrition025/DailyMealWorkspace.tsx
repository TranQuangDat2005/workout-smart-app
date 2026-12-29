import ValidatedForm from '../../components/ValidatedForm';
import { decimal } from '../../components/fieldValidation';
import MacroForm from './MacroForm';
import MaterialIcon from '../../components/MaterialIcon';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { listFoodReferences, type FoodReferenceRecord } from '../../desktop/foodReferenceStore';
import {
  getConsumptionHistory025, getDaily025, getPeriod025, getTarget025, previewPlan025, recordConsumption025, saveMeal025, setMealState025, setTarget025,
  type ConsumptionHistory025, type Daily025, type Meal025, type PlanPreview025, type Summary025, type TargetRevision025,
} from '../../desktop/meal025';
import { adjustPantry025, listPantry025, type PantryItem025 } from '../../desktop/pantry025';
import { saveProfile, type ProfileInput } from '../../desktop/profile';
import { missingTdeeFields, tdee } from '../../domain/nutrition';
import { localDate } from '../../domain/schedule';

const mutation = (kind: string) => { const id = crypto.randomUUID(); return { operationId: id, idempotencyKey: `${kind}:${id}`, payloadVersion: 1 as const }; };
const formatKcal = (value: string) => `${(Number(value) / 1000).toFixed(0)} kcal`;
const formatGrams = (value: string) => `${(Number(value) / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} g`;
const formatMass = (value: bigint) => `${(Number(value) / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 3 })} g`;
const normalizeFoodSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd');

function foodItemView(meal: Meal025, event?: ConsumptionHistory025) {
  const actualByComponent = new Map(event?.components.flatMap((component) => component.plannedComponentId ? [[component.plannedComponentId, BigInt(component.actualMg)] as const] : []) ?? []);
  const totals = meal.components.reduce((sum, component) => {
    const planned = BigInt(component.plannedMg);
    const amount = event ? actualByComponent.get(component.componentId) ?? 0n : planned;
    const scale = (value: string) => planned > 0n ? BigInt(value) * amount / planned : 0n;
    return { amount: sum.amount + amount, protein: sum.protein + scale(component.proteinMg), carb: sum.carb + scale(component.carbMg), fat: sum.fat + scale(component.fatMg), energy: sum.energy + scale(component.energyMcal) };
  }, { amount: 0n, protein: 0n, carb: 0n, fat: 0n, energy: 0n });
  const name = meal.components.map((component) => component.foodName).join(' · ');
  return {
    status: event ? 'Đã ăn' : 'Chưa ăn',
    title: `${name} (${formatMass(totals.amount)})`,
    nutrients: [
      ['Protein', formatGrams(String(totals.protein))], ['Carb', formatGrams(String(totals.carb))],
      ['Fat', formatGrams(String(totals.fat))], ['Kcal', formatKcal(String(totals.energy))],
    ] as const,
  };
}

export default function DailyMealWorkspace({ profile, onNavigate, onProfileSaved, nutritionVersion }: { nutritionVersion?:number;profile: ProfileInput; onNavigate?: (view: 'food-reference' | 'pantry') => void; onProfileSaved?: (profile: ProfileInput) => void }) {
  const [date, selectDate] = useState(localDate());
  function setDate(next:string){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(next)||next<'0001-01-01'||next===date)return;
    selectDate(next);setPreview(undefined);setActualGrams({});setEditingMeals({});setError('');setNotice('');
  }
  const [mode, setMode] = useState<'day'|'week'|'month'>('day');
  const [daily, setDaily] = useState<Daily025>();
  const [period, setPeriod] = useState<Summary025[]>([]);
  const [periodTargets, setPeriodTargets] = useState<Array<TargetRevision025 | null>>([]);
  const [foods, setFoods] = useState<FoodReferenceRecord[]>([]);
  const [pantry, setPantry] = useState<PantryItem025[]>([]);
  const [foodId, setFoodId] = useState('');
  const [foodSearch, setFoodSearch] = useState('');
  const [foodPickerOpen, setFoodPickerOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastEvents, setLastEvents] = useState<Record<string, ConsumptionHistory025>>({});
  const [actualGrams, setActualGrams] = useState<Record<string, string>>({});
  const [editingMeals, setEditingMeals] = useState<Record<string, boolean>>({});
  const [preview, setPreview] = useState<PlanPreview025>();
  const [notice, setNotice] = useState('');

  const range = useMemo(() => {
    const start = new Date(`${date}T12:00:00`);
    const from = new Date(start);
    const to = new Date(start);
    if (mode === 'week') { const day = (start.getDay() + 6) % 7; from.setDate(start.getDate() - day); to.setDate(from.getDate() + 6); }
    if (mode === 'month') { from.setDate(1); to.setMonth(from.getMonth() + 1, 0); }
    return [from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)] as const;
  }, [date, mode]);
  const periodDates = useMemo(() => {
    const dates: string[] = [];
    const cursor = new Date(`${range[0]}T12:00:00`);
    const end = new Date(`${range[1]}T12:00:00`);
    while (cursor <= end) { dates.push(cursor.toISOString().slice(0, 10)); cursor.setDate(cursor.getDate() + 1); }
    return dates;
  }, [range]);
  const filteredFoods = useMemo(() => {
    const query = normalizeFoodSearch(foodSearch.trim());
    return query ? foods.filter((food) => normalizeFoodSearch(food.name).includes(query)) : foods;
  }, [foodSearch, foods]);
  useEffect(() => {
    const query = normalizeFoodSearch(foodSearch.trim());
    const exact = foods.find((food) => normalizeFoodSearch(food.name) === query);
    if (foodId !== (exact?.foodId ?? '')) setFoodId(exact?.foodId ?? '');
  }, [foodId, foodSearch, foods]);

  const load = useCallback(async () => {
    try {
      const [workspace, references, history, stock] = await Promise.all([getDaily025(date), listFoodReferences(), getConsumptionHistory025(date), listPantry025()]);
      setDaily(workspace); setFoods(references); setPantry(stock); setFoodId((current) => current || references[0]?.foodId || ''); setFoodSearch((current) => current || references[0]?.name || '');
      setLastEvents(Object.fromEntries(history.filter(item => item.effective && item.eventType !== 'Reversed' && item.mealId).map(item => [item.mealId as string, item])));
      if (mode === 'day') { setPeriod([]); setPeriodTargets([]); }
      else {
        const [summaries, targets] = await Promise.all([getPeriod025(range[0], range[1]), Promise.all(periodDates.map(getTarget025))]);
        setPeriod(summaries); setPeriodTargets(targets);
      }
      setError('');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
  }, [date, mode, periodDates, range]);
  useEffect(() => { void load(); }, [load,nutritionVersion]);

  async function savePersonalMetrics(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); setBusy(true);
    try {
      const saved = await saveProfile({
        ...profile,
        age: Number(data.get('age')),
        sex: String(data.get('sex')) as NonNullable<ProfileInput['sex']>,
        heightCm: decimal(data.get('heightCm')),
        weightKg: decimal(data.get('weightKg')),
        activityLevel: String(data.get('activityLevel')) as NonNullable<ProfileInput['activityLevel']>,
      });
      onProfileSaved?.(saved); setError(''); setNotice('Đã cập nhật thông số bản thân.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing = missingTdeeFields(profile, profile.weightKg);
    if (missing.length) { setError(`Cần bổ sung ${missing.join(', ')}`); return; }
    const data = new FormData(event.currentTarget);
    const adjustment = decimal(data.get('adjustment'));
    const p = decimal(data.get('protein')); const c = decimal(data.get('carb')); const f = decimal(data.get('fat'));
    setBusy(true);
    try {
      await setTarget025({ effectiveLocalDate: date, timezone: profile.timezone, tdeeMcal: String(tdee(profile) * 1000), adjustmentMcal: String(Math.round(adjustment * 1000)), pBp: Math.round(p * 100), cBp: Math.round(c * 100), fBp: Math.round(f * 100), feature024Ref: `profile:${profile.displayName}`, confirmedAt: new Date().toISOString(), ...mutation('target') });
      setPreview(undefined);await load(); setNotice('Đã cập nhật mục tiêu dinh dưỡng.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  async function saveMeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); const grams = decimal(data.get('grams'));
    const food = foods.find((item) => item.foodId === foodId);
    if (!food) { setError('Hãy chọn dữ liệu thực phẩm trước.'); return; }
    setBusy(true);
    try {
      await saveMeal025({ planId: daily?.plan?.planId, planExpectedRevision: daily?.plan?.revision, localDate: date, timezone: profile.timezone, label: food.name, sortOrder: daily?.plan?.meals.length ?? 0, components: [{ foodId, plannedMg: String(Math.round(grams * 1000)) }], policy: { diet: 'omnivore', blockedAllergens: [] }, mutation: mutation('meal') });
      form.reset(); await load(); setNotice('Đã thêm thực phẩm vào ngày.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  const amountMg = (meal:Meal025) => meal.components[0].plannedMg;
  function toggleMealEditor(meal:Meal025) {
    const id=meal.mealId;
    setActualGrams(old=>({...old,[id]:String(Number(amountMg(meal))/1000)}));
    setEditingMeals(old=>({...old,[id]:!old[id]}));
  }

  async function markEaten(meal: Meal025) {
    const component = meal.components[0]; const actualMg = amountMg(meal); setBusy(true);
    try {
      await recordConsumption025({ streamId: `meal:${meal.mealId}:${crypto.randomUUID()}`, mealId: meal.mealId, localDate: date, timezone: profile.timezone, eventType: 'Recorded', components: [{ plannedComponentId: component.componentId, foodId: component.foodId, actualMg, source: 'Pantry', classification: BigInt(actualMg)<BigInt(component.plannedMg)?'partial':'matched' }], mutation: mutation('consume') });
      await load(); setNotice('Đã ghi nhận thực phẩm là đã ăn.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  async function removeEaten(meal: Meal025) {
    const previous = lastEvents[meal.mealId]; if (!previous) return; setBusy(true);
    try {
      await recordConsumption025({ streamId: previous.streamId, mealId: meal.mealId, localDate: date, timezone: profile.timezone, eventType: 'Reversed', replacesEventId: previous.eventId, components: [], mutation: mutation('reverse') });
      setEditingMeals((value) => ({ ...value, [meal.mealId]: false })); await load(); setNotice('Đã bỏ ghi nhận đã ăn.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  async function removePlanned(meal: Meal025) {
    const item = foodItemView(meal);
    if (!window.confirm(`Xóa “${item.title}” khỏi ngày ${date}?`)) return;
    setBusy(true);
    try {
      await setMealState025({ mealId: meal.mealId, expectedRevision: meal.revision, toState: 'Skipped', mutation: mutation('meal-remove') });
      setEditingMeals((value) => ({ ...value, [meal.mealId]: false })); await load(); setNotice('Đã xóa thực phẩm khỏi ngày.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  async function saveAmount(meal: Meal025) {
    const component = meal.components[0]; const previous = lastEvents[meal.mealId]; const nextMg = String(Math.round(decimal(actualGrams[meal.mealId])*1000)); setBusy(true);
    try {
      if (BigInt(nextMg) <= 0n) throw new Error('Lượng thực tế phải lớn hơn 0 g');
      if (previous) await recordConsumption025({ streamId: previous.streamId, mealId: meal.mealId, localDate: date, timezone: profile.timezone, eventType: 'Corrected', replacesEventId: previous.eventId, components: [{ plannedComponentId: component.componentId, foodId: component.foodId, actualMg: nextMg, source: 'Pantry', classification: BigInt(nextMg)<BigInt(component.plannedMg)?'partial':'matched' }], mutation: mutation('correct') });
      else await saveMeal025({ planId: daily?.plan?.planId, planExpectedRevision: daily?.plan?.revision, mealId: meal.mealId, mealExpectedRevision: meal.revision, localDate: date, timezone: profile.timezone, label: meal.label, sortOrder: meal.sortOrder, components: meal.components.map((item, index) => ({ componentId: item.componentId, foodId: item.foodId, plannedMg: index === 0 ? nextMg : item.plannedMg })), policy: { diet: 'omnivore', blockedAllergens: [] }, mutation: mutation('meal-edit') });
      setEditingMeals((value) => ({ ...value, [meal.mealId]: false })); await load(); setNotice(previous ? 'Đã sửa lượng đã ăn.' : 'Đã sửa lượng dự kiến.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  async function markPurchased(meal: Meal025) {
    const component = meal.components[0]; const current = pantry.find((item) => item.foodId === component.foodId); const missing = BigInt(amountMg(meal)) - BigInt(current?.stockMg ?? '0');
    if (missing <= 0n) return; const operationId = crypto.randomUUID(); setBusy(true);
    try {
      await adjustPantry025({ itemId: current?.itemId, foodId: component.foodId, deltaMg: missing.toString(), expectedRevision: current?.revision, operationId, idempotencyKey: `pantry-purchased:${operationId}`, payloadVersion: 1, expiresOn: current?.expiresOn ?? undefined, location: current?.location ?? undefined });
      await load(); setNotice(`Đã mua bù ${formatMass(missing)} vào kho.`);
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  async function suggest() {
    try {
      const pantry = await listPantry025(); const available = pantry.filter((item) => BigInt(item.stockMg) > 0n);
      if (!available.length) { setError('Kho chưa có thực phẩm để gợi ý; bạn có thể lập bữa thủ công.'); return; }
      const food = foods.find((item) => item.foodId === available[0].foodId); if (!food) return;
      setFoodSearch(food.name); setFoodId(food.foodId); setFoodPickerOpen(false); setError('');setNotice('Đã chọn '+food.name+'. Nhập khối lượng rồi nhấn Thêm thực phẩm.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
  }

  async function buildPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); setBusy(true);
    try { const targetMcal = daily?.target?.targetMcal; if (!targetMcal) throw new Error('Hãy xác nhận mục tiêu macro trước khi lập nhiều ngày.'); setPreview(await previewPlan025({ startDate: date, dayCount: Number(data.get('days')), targetMcal })); setError(''); }
    catch (caught) { setError(String((caught as Error).message ?? caught)); } finally { setBusy(false); }
  }

  async function confirmPreview() {
    if (!preview) return; setBusy(true);
    try {
      for (const day of preview.days.filter(item => item.status === 'ready')) {
        const current = await getDaily025(day.localDate);
        await saveMeal025({ planId: current.plan?.planId, planExpectedRevision: current.plan?.revision, localDate: day.localDate, timezone: profile.timezone, label: 'Gợi ý tự động', sortOrder: current.plan?.meals.length ?? 0, components: day.components.map(component => ({ foodId: component.foodId, plannedMg: component.plannedMg })), policy: { diet: 'omnivore', blockedAllergens: [] }, mutation: mutation('planner-confirm') });
      }
      setPreview(undefined); await load(); setNotice('Đã thêm các ngày đủ thực phẩm vào thực đơn.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); } finally { setBusy(false); }
  }

  const summary = daily?.summary;
  const dailyProgress = [
    { label: 'Protein', eaten: formatGrams(summary?.proteinMg ?? '0'), target: formatGrams(daily?.target?.proteinMg ?? '0') },
    { label: 'Carb', eaten: formatGrams(summary?.carbMg ?? '0'), target: formatGrams(daily?.target?.carbMg ?? '0') },
    { label: 'Fat', eaten: formatGrams(summary?.fatMg ?? '0'), target: formatGrams(daily?.target?.fatMg ?? '0') },
    { label: 'Kcal', eaten: formatKcal(summary?.eatenEnergyMcal ?? '0'), target: formatKcal(daily?.target?.targetMcal ?? summary?.targetEnergyMcal ?? '0') },
  ];
  const aggregateEaten = period.reduce((total, item) => ({
    energy: total.energy + BigInt(item.eatenEnergyMcal), protein: total.protein + BigInt(item.proteinMg),
    carb: total.carb + BigInt(item.carbMg), fat: total.fat + BigInt(item.fatMg),
  }), { energy: 0n, protein: 0n, carb: 0n, fat: 0n });
  const aggregateTarget = periodTargets.reduce((total, target) => ({
    energy: total.energy + BigInt(target?.targetMcal ?? '0'), protein: total.protein + BigInt(target?.proteinMg ?? '0'),
    carb: total.carb + BigInt(target?.carbMg ?? '0'), fat: total.fat + BigInt(target?.fatMg ?? '0'),
  }), { energy: 0n, protein: 0n, carb: 0n, fat: 0n });
  const periodProgress = [
    { label: 'Protein', eaten: formatGrams(String(aggregateEaten.protein)), target: formatGrams(String(aggregateTarget.protein)) },
    { label: 'Carb', eaten: formatGrams(String(aggregateEaten.carb)), target: formatGrams(String(aggregateTarget.carb)) },
    { label: 'Fat', eaten: formatGrams(String(aggregateEaten.fat)), target: formatGrams(String(aggregateTarget.fat)) },
    { label: 'Kcal', eaten: formatKcal(String(aggregateEaten.energy)), target: formatKcal(String(aggregateTarget.energy)) },
  ];
  const activeMeals = daily?.plan?.meals.filter((meal) => meal.state !== 'Skipped') ?? [];
  const moveDate = (days: number) => { const next = new Date(`${date}T12:00:00`); next.setDate(next.getDate() + days); setDate(next.toISOString().slice(0, 10)); };
  return <div className="daily-meal-workspace">
    {error && <p role="alert" className={error.startsWith('Gợi ý') ? 'suggestion' : 'error'}>{error}</p>}
    {notice && <p role="status" className="suggestion">{notice}</p>}
    <section className="nutrition-toolbar panel">
      <div className="date-stepper"><button type="button" className="icon-button" aria-label="Ngày trước" onClick={() => moveDate(-1)}><MaterialIcon name="chevron_left"/></button><label className="field"><span className="visually-hidden">Ngày</span><input required type="date" min="0001-01-01" max="9999-12-31" value={date} onChange={(event) => setDate(event.target.value)} /></label><button type="button" className="icon-button" aria-label="Ngày sau" onClick={() => moveDate(1)}><MaterialIcon name="chevron_right"/></button><button type="button" className="secondary" onClick={() => setDate(localDate())}>Hôm nay</button></div>
      <nav className="schedule-day-tabs nutrition-view-tabs" aria-label="Chế độ xem thực đơn">{(['day','week','month'] as const).map(value => <button type="button" className={mode===value?'active':''} key={value} onClick={() => setMode(value)}>{value==='day'?'Ngày':value==='week'?'Tuần':'Tháng'}</button>)}</nav>
    </section>
    {mode !== 'day' ? <section className="nutrition-section"><div className="section-heading"><h2>{new Date(`${range[0]}T12:00:00`).toLocaleDateString('vi-VN')} – {new Date(`${range[1]}T12:00:00`).toLocaleDateString('vi-VN')}</h2></div>
      <div className="macro-cards summary-primary" aria-label={`Tổng quan dinh dưỡng ${mode === 'week' ? 'tuần' : 'tháng'}`}>{periodProgress.map(({ label, eaten, target }) => <article key={label} aria-label={`${label}: đã ăn ${eaten}, mục tiêu ${target}`}><span className="summary-card-label">{label}</span><p className="summary-progress"><strong>{eaten}</strong>{!parseFloat(target)?<span>Chưa đặt</span>:<span>/ {target}</span>}</p></article>)}</div>
      <div className="period-list">{period.length ? period.map(item => <button className="period-row" key={item.localDate} onClick={() => { setDate(item.localDate); setMode('day'); }}><strong>{new Date(`${item.localDate}T12:00:00`).toLocaleDateString('vi-VN',{weekday:'short',day:'2-digit',month:'2-digit'})}</strong><span>Đã ăn {formatKcal(item.eatenEnergyMcal)}</span><span>Còn {formatKcal(item.remainingEnergyMcal)}</span><span>Vượt {formatKcal(item.overEnergyMcal)}</span></button>) : <p className="empty">Chưa có dữ liệu trong khoảng này. Chọn Ngày để bắt đầu lập thực đơn.</p>}</div>
    </section> : <>
      <section className="macro-cards summary-primary" aria-label="Tổng quan dinh dưỡng ngày">{dailyProgress.map(({ label, eaten, target }) => <article key={label} aria-label={`${label}: đã ăn ${eaten}, mục tiêu ${target}`}><span className="summary-card-label">{label}</span><p className="summary-progress"><strong>{eaten}</strong>{!parseFloat(target)?<span>Chưa đặt</span>:<span>/ {target}</span>}</p></article>)}</section>
      <details className="panel disclosure" open={!activeMeals.length}><summary>Thêm thực phẩm vào ngày</summary>{foods.length ? <ValidatedForm key={date} className="inline-form" onSubmit={saveMeal}><div className="field food-combobox"><label htmlFor="daily-food-combobox">Thực phẩm</label><input id="daily-food-combobox" type="search" role="combobox" aria-autocomplete="list" aria-expanded={foodPickerOpen} aria-controls="daily-food-options" value={foodSearch} placeholder="Nhập tên thực phẩm" autoComplete="off" onFocus={() => setFoodPickerOpen(true)} onBlur={(event) => { if (!(event.relatedTarget as HTMLElement | null)?.closest('#daily-food-options')) setFoodPickerOpen(false); }} onChange={(event) => { setNotice(''); setFoodSearch(event.target.value); setFoodPickerOpen(true); }} onKeyDown={(event) => { if(event.key==='Escape'&&foodPickerOpen){event.preventDefault();event.stopPropagation();setFoodPickerOpen(false);} if (event.key === 'Enter' && filteredFoods.length === 1 && !foodId) { event.preventDefault(); const food = filteredFoods[0]; setFoodSearch(food.name); setFoodId(food.foodId); setFoodPickerOpen(false); } }}/>{foodPickerOpen && (filteredFoods.length ? <div className="food-combobox-options" id="daily-food-options" role="listbox">{filteredFoods.map((food) => <button type="button" role="option" aria-selected={food.foodId === foodId} className="food-combobox-option" key={food.foodId} onMouseDown={(event) => event.preventDefault()} onClick={() => { setFoodSearch(food.name); setFoodId(food.foodId); setFoodPickerOpen(false); }}>{food.name}</button>)}</div> : <p className="food-combobox-empty" role="status">Không tìm thấy thực phẩm phù hợp.</p>)}</div>{<><label className="field">Khối lượng dự kiến <span>g</span><input name="grams" required type="text" data-decimals="3" inputMode="decimal" min="0.001" step="0.001"/></label>{filteredFoods.length>0&&<button className="primary" disabled={busy || !foodId}>Thêm thực phẩm</button>}<button type="button" className="secondary" onClick={() => void suggest()}>Chọn từ kho</button></>}</ValidatedForm> : <div className="empty-state"><p>Chưa có dữ liệu thực phẩm.</p><button className="primary" onClick={() => onNavigate?.('food-reference')}>Thêm dữ liệu thực phẩm</button></div>}</details>
      <details className="panel disclosure"><summary>Cài đặt mục tiêu và công cụ nâng cao</summary>
        <section><h2>Thông số bản thân</h2><p className="muted">Dùng để tính mức năng lượng duy trì và mục tiêu dinh dưỡng.</p><ValidatedForm key={JSON.stringify([profile.age,profile.weightKg,profile.heightCm,profile.sex,profile.activityLevel])} className="inline-form" onSubmit={savePersonalMetrics}><label className="field">Tuổi<input name="age" type="number" required min="10" max="120" defaultValue={profile.age ?? ''}/></label><label className="field">Giới tính sinh học<select name="sex" required defaultValue={profile.sex ?? ''}><option value="" disabled>Chọn giới tính</option><option value="male">Nam</option><option value="female">Nữ</option></select></label><label className="field">Chiều cao <span>cm</span><input name="heightCm" type="text" inputMode="decimal" data-decimals="1" required min="100" max="250" step="0.1" defaultValue={profile.heightCm ?? ''}/></label><label className="field">Cân nặng <span>kg</span><input name="weightKg" type="text" inputMode="decimal" data-decimals="1" required min="20" max="500" step="0.1" defaultValue={profile.weightKg ?? ''}/></label><label className="field">Mức vận động<select name="activityLevel" required defaultValue={profile.activityLevel ?? ''}><option value="" disabled>Chọn mức vận động</option><option value="sedentary">Ít vận động</option><option value="light">Vận động nhẹ</option><option value="moderate">Vận động vừa</option><option value="active">Vận động nhiều</option><option value="very_active">Vận động rất nhiều</option></select></label><button className="primary" disabled={busy}>Lưu thông số bản thân</button></ValidatedForm></section>
        <section><h2>Mục tiêu dinh dưỡng</h2>{daily?.target ? <p>{formatKcal(daily.target.targetMcal)} · Đạm {Number(daily.target.proteinMg)/1000} g · Carb {Number(daily.target.carbMg)/1000} g · Béo {Number(daily.target.fatMg)/1000} g</p> : <p className="empty">Chưa có mục tiêu đã xác nhận.</p>}<MacroForm key={date+(daily?.target?.id??"")} target={daily?.target} save={saveTarget} busy={busy}/></section>
        <section><h2>Lập nhiều ngày từ thực phẩm trong kho</h2><p className="muted">Chỉ dùng khối lượng mỗi khẩu phần bạn đã xác minh trong Dữ liệu thực phẩm.</p><ValidatedForm key={date} className="inline-form" onSubmit={buildPreview}><label className="field">Số ngày<input name="days" required onChange={()=>setPreview(undefined)} type="number" min="1" max="14" defaultValue="7"/></label><button className="secondary" disabled={busy}>Xem trước</button></ValidatedForm>{preview && <div className="period-list" aria-label="Bản xem trước thực đơn">{preview.warnings.map(warning => <div className="empty-state" key={warning}><p>{warning}</p><button className="secondary" onClick={() => onNavigate?.('food-reference')}>Bổ sung khẩu phần</button></div>)}{preview.days.map(day => <article className="period-row" key={day.localDate}><strong>{new Date(`${day.localDate}T12:00:00`).toLocaleDateString('vi-VN')}</strong><span className="tag">{day.status==='ready'?'Đủ trong kho':day.status==='shortage'?'Thiếu trong kho':'Cần bổ sung dữ liệu'}</span><p>{day.components.length ? day.components.map(component => `${component.foodName} ${Number(component.plannedMg)/1000} g${Number(component.shortageMg)>0?` (thiếu ${Number(component.shortageMg)/1000} g)`:''}`).join(' · ') : 'Chưa có khẩu phần đã xác minh'}</p>{day.status==='shortage' && <button className="secondary" onClick={() => onNavigate?.('pantry')}>Bổ sung kho</button>}</article>)}<button type="button" className="primary" disabled={busy||!preview.days.some(day=>day.status==='ready')} onClick={() => void confirmPreview()}>Thêm các ngày đủ thực phẩm</button></div>}</section>
      </details>
      <section className="nutrition-section"><div className="section-heading"><div><p className="eyebrow">TRONG NGÀY</p><h2>Thực phẩm trong ngày</h2></div></div>{activeMeals.length ? <div className="meal-list">{activeMeals.map(meal => {
        const used = lastEvents[meal.mealId]; const item = foodItemView(meal, used); const editing = Boolean(editingMeals[meal.mealId]);
        const component = meal.components[0]; const stock = pantry.find((entry) => entry.foodId === component.foodId); const missingMg = used ? 0n : BigInt(amountMg(meal)) - BigInt(stock?.stockMg ?? '0');
        return <article className="panel meal-card" key={meal.mealId}><div className="food-item-summary">
          <div className="food-item-toolbar"><span className={`tag ${used ? 'is-eaten' : ''}`}>{item.status}</span><div className="food-item-actions" aria-label={`Thao tác ${item.title}`}>
            {!used && <button type="button" className="food-action-button" aria-label="Đánh dấu đã ăn" title={missingMg > 0n ? 'Cần mua bù trước khi ghi đã ăn' : 'Đánh dấu đã ăn'} disabled={busy || editing || missingMg > 0n} onClick={() => void markEaten(meal)}><MaterialIcon name="check"/></button>}
            {!used && missingMg > 0n && <button type="button" className="food-action-button restock" aria-label={`Đã mua bù ${formatMass(missingMg)}`} title={`Đã mua bù ${formatMass(missingMg)}`} disabled={busy||editing} onClick={() => void markPurchased(meal)}><MaterialIcon name="shopping_bag"/></button>}
            {used && <button type="button" className="food-action-button" aria-label="Hoàn tác đã ăn" title="Hoàn tác đã ăn" disabled={busy} onClick={() => void removeEaten(meal)}><MaterialIcon name="undo"/></button>}
            {!used && <button type="button" className="food-action-button danger" aria-label="Xóa khỏi ngày" title="Xóa khỏi ngày" disabled={busy} onClick={() => void removePlanned(meal)}><MaterialIcon name="delete"/></button>}
            {!used && <button type="button" className={`food-action-button ${editing ? 'is-active' : ''}`} aria-label="Sửa mục thực phẩm" title="Sửa" aria-expanded={editing} aria-controls={`food-edit-${meal.mealId}`} disabled={busy} onClick={()=>toggleMealEditor(meal)}><MaterialIcon name="edit"/></button>}
          </div></div>
          <h3>{item.title}</h3><dl className="food-item-nutrients" aria-label={`Dinh dưỡng ${item.title}`}>{item.nutrients.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </div>{!used && editing && <ValidatedForm onSubmit={()=>void saveAmount(meal)} className="meal-edit-panel" id={`food-edit-${meal.mealId}`}><label className="field">Lượng dự kiến <span>g</span><input required type="text" data-decimals="3" inputMode="decimal" min="0.001" value={actualGrams[meal.mealId]??String(Number(component.plannedMg)/1000)} onChange={event=>setActualGrams(value=>({...value,[meal.mealId]:event.target.value}))}/></label><div className="food-item-actions">
          <button type="button" className="secondary" disabled={busy} onClick={()=>toggleMealEditor(meal)}>Hủy</button><button type="submit" className="food-action-button" aria-label="Lưu khối lượng" title="Lưu" disabled={busy}><MaterialIcon name="save"/></button>
        </div></ValidatedForm>}</article>
      })}</div> : <div className="empty-state"><p>Chưa có thực phẩm nào trong ngày này.</p><p>Thêm thực phẩm bên dưới hoặc chuẩn bị dữ liệu thực phẩm nếu đây là lần đầu.</p>{!foods.length && <button className="primary" onClick={() => onNavigate?.('food-reference')}>Thêm dữ liệu thực phẩm</button>}</div>}</section>
    </>}
  </div>;
}
