import { useEffect, useState } from 'react';
import { getConsumptionHistory025, getPeriod025 } from '../../desktop/meal025';
import { loadNutrition } from '../../desktop/nutritionStore';
import { MacroSummary, mealNutrition } from '../../domain/nutrition';

type RangePreset = 'all' | '7' | '30' | '90' | 'custom';
type NutritionDay = MacroSummary & { date: string };

const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function presetRange(preset: Exclude<RangePreset, 'custom'>) {
  if (preset === 'all') return { from: '0001-01-01', to: '9999-12-31' };
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - Number(preset) + 1);
  return { from: isoDate(from), to: isoDate(today) };
}

function add(left: MacroSummary, right: MacroSummary): MacroSummary {
  return {
    calories: left.calories + right.calories,
    protein: left.protein + right.protein,
    carbs: left.carbs + right.carbs,
    fat: left.fat + right.fat,
  };
}

async function loadHistory(from: string, to: string): Promise<NutritionDay[]> {
  const daily = await getPeriod025(from, to);
  const meals = await Promise.all(daily.map(async (value) => {
    const day = {
      date: value.localDate,
      calories: Number(value.eatenEnergyMcal) / 1000,
      protein: Number(value.proteinMg) / 1000,
      carbs: Number(value.carbMg) / 1000,
      fat: Number(value.fatMg) / 1000,
    };
    if (day.calories || day.protein || day.carbs || day.fat) return day;
    // Zero totals can also represent an item recorded with zero nutrients.
    const history = await getConsumptionHistory025(day.date);
    return history.some((event) => event.effective && event.eventType !== 'Reversed') ? day : null;
  }));

  const byDate = new Map<string, NutritionDay>();
  for (const day of meals) {
    if (day) byDate.set(day.date, day);
  }
  const currentDates = new Set(byDate.keys());
  const legacy = loadNutrition();
  for (const meal of legacy.meals) {
    if (meal.status === 'planned' || meal.date < from || meal.date > to || currentDates.has(meal.date)) continue;
    const nutrients = meal.nutritionSnapshot ?? mealNutrition(meal, legacy.foods);
    byDate.set(meal.date, { ...add(byDate.get(meal.date) ?? zero, nutrients), date: meal.date });
  }
  return [...byDate.values()].sort((left, right) => right.date.localeCompare(left.date));
}

export default function StatisticsWorkspace() {
  const [preset, setPreset] = useState<RangePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [result, setResult] = useState<{ from: string; to: string; days: NutritionDay[] | null }>();
  const { from, to } = preset === 'custom' ? { from: customFrom, to: customTo } : presetRange(preset);
  const validRange = Boolean(from && to && from <= to);
  const current = result?.from === from && result.to === to ? result : undefined;

  useEffect(() => {
    if (!validRange) return;
    let active = true;
    void loadHistory(from, to).then(
      (days) => { if (active) setResult({ from, to, days }); },
      () => { if (active) setResult({ from, to, days: null }); },
    );
    return () => { active = false; };
  }, [from, to, validRange]);

  const total = current?.days?.reduce(add, zero);
  return <div className="stats-page">
    <header className="stats-toolbar">
      <label className="field">Khoảng thời gian<select aria-label="Khoảng thống kê" value={preset} onChange={(event) => setPreset(event.target.value as RangePreset)}>
        <option value="all">Toàn bộ</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="90">90 ngày</option><option value="custom">Tùy chỉnh</option>
      </select></label>
      {preset === 'custom' && <div className="inline-form">
        <label className="field">Từ ngày<input aria-label="Từ ngày thống kê" type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} /></label>
        <label className="field">Đến ngày<input aria-label="Đến ngày thống kê" type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} /></label>
      </div>}
    </header>
    {total && <section className="macro-cards" aria-label="Tổng dinh dưỡng trong khoảng đã chọn">
      <article><strong>{number.format(total.calories)} kcal</strong><span>Năng lượng đã ăn</span></article>
      <article><strong>{number.format(total.protein)} g</strong><span>Đạm đã ăn</span></article>
      <article><strong>{number.format(total.carbs)} g</strong><span>Carb đã ăn</span></article>
      <article><strong>{number.format(total.fat)} g</strong><span>Chất béo đã ăn</span></article>
    </section>}
    <section className="panel" aria-labelledby="nutrition-history-title">
      <h2 id="nutrition-history-title">Theo ngày</h2>
      {!from || !to ? <p>Chọn ngày bắt đầu và ngày kết thúc.</p>
        : !validRange ? <p role="alert">Ngày bắt đầu phải trước hoặc cùng ngày kết thúc.</p>
        : !current ? <p role="status">Đang tải lịch sử dinh dưỡng…</p>
        : !current.days ? <p role="alert">Không tải được lịch sử dinh dưỡng. Hãy mở lại mục Thống kê để thử lại.</p>
        : current.days.length === 0 ? <p className="empty">Chưa có bữa ăn nào được ghi nhận trong khoảng này.</p>
        : <ol aria-label="Dinh dưỡng theo ngày" role="list">{current.days.map((day) => <li key={day.date}>
          <time dateTime={day.date}>{day.date}</time>
          <div>
            <strong>{number.format(day.calories)} kcal</strong>
            <div>Đạm {number.format(day.protein)} g · Carb {number.format(day.carbs)} g · Chất béo {number.format(day.fat)} g</div>
          </div>
        </li>)}</ol>}
    </section>
  </div>;
}
