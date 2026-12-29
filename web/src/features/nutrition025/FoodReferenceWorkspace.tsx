import ValidatedForm from '../../components/ValidatedForm';
import { decimal } from '../../components/fieldValidation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  archiveFoodReference,
  listFoodReferences,
  upsertFoodReference,
  type FoodReferenceRecord,
} from '../../desktop/foodReferenceStore';
import type { FoodDietaryTag, FoodReferenceDraft, FoodVerification } from '../../domain/feature025/food';
import FoodImportPanel from './FoodImportPanel';

const number = (data: FormData, key: string): number => decimal(data.get(key));
const fixed = (value: number, scale: number): string => Math.round(value * scale).toString();
const isFoodVerification = (value: string): value is FoodVerification => value === 'verified' || value === 'unverified' || value === 'needs_input';

export default function FoodReferenceWorkspace() {
  const [foods, setFoods] = useState<FoodReferenceRecord[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<FoodReferenceRecord>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [archivePending, setArchivePending] = useState<string>();

  const load = useCallback(async (search: string) => {
    try { setFoods(await listFoodReferences(search)); setError(''); }
    catch (caught) { setError(String((caught as Error).message ?? caught)); }
  }, []);
  useEffect(() => { void load(''); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const dietaryTags = editing?.dietaryTags.filter((tag): tag is FoodDietaryTag => tag === 'vegetarian' || tag === 'vegan') ?? [];
    const conversions = editing?.conversions.filter((item) => isFoodVerification(item.verification)).map((item) => ({
      unit_code: item.unitCode, mg_per_unit: item.mgPerUnit, verification: item.verification as FoodVerification,
    })) ?? [];
    const draft: FoodReferenceDraft = {
      name: String(data.get('name')).trim(),
      base_mg: fixed(number(data, 'baseGrams'), 1000),
      nutrition: {
        protein_mg: fixed(number(data, 'protein'), 1000),
        carb_mg: fixed(number(data, 'carb'), 1000),
        fat_mg: fixed(number(data, 'fat'), 1000),
        energy_mcal: fixed(number(data, 'calories'), 1000),
      },
      provenance: String(data.get('provenance')),
      verification: 'verified',
      kind: editing?.kind === 'composite' ? 'composite' : 'single',
      allergen_state: 'verified',
      allergens: String(data.get('allergens')).split(',').map((value) => value.trim()).filter(Boolean),
      dietary_tags: dietaryTags,
      conversions,
    };
    setBusy(true);
    try {
      await upsertFoodReference({ foodId: editing?.foodId, expectedRevision: editing?.revision, draft });
      form.reset();
      setEditing(undefined);
      await load(query);
      setNotice(editing ? 'Đã lưu phiên bản mới.' : 'Đã thêm thực phẩm. Bạn có thể nhập số lượng vào kho.');
    } catch (caught) {
      setError(String((caught as Error).message ?? caught));
    } finally { setBusy(false); }
  }

  async function archive(food: FoodReferenceRecord) {
    setBusy(true);
    try { await archiveFoodReference(food.foodId, food.revision); setEditing(undefined); setArchivePending(undefined); await load(query); setNotice('Đã ngừng sử dụng thực phẩm.'); }
    catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  return <>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="suggestion">{notice}</p>}
    <section className="nutrition-search">
      <h2>Tìm thực phẩm</h2>
      <ValidatedForm className="inline-form" onSubmit={(event) => { event.preventDefault(); void load(query); }}>
        <label className="field">Tên thực phẩm<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ví dụ: cơm trắng" /></label>
        <button className="secondary">Tìm</button>
      </ValidatedForm>
    </section>
    <FoodImportPanel onImported={() => load(query)} />
    <div className="nutrition-grid">{foods.map((food) => <article className="panel" key={food.foodId}>
      <span className="tag">Đã xác minh · bản {food.version}</span><h2>{food.name}</h2>
      <p>{Number(food.nutritionPer100g.energyMcal ?? 0) / 1000} kcal/100 g · Đạm {Number(food.nutritionPer100g.proteinMg ?? 0) / 1000} g · Carb {Number(food.nutritionPer100g.carbMg ?? 0) / 1000} g · Béo {Number(food.nutritionPer100g.fatMg ?? 0) / 1000} g</p>
      <div className="inline-form"><button className="secondary" disabled={busy} onClick={() => { setEditing(food); setArchivePending(undefined);setError('');setNotice('');requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.nutrition-form input[name="name"]')?.focus()); }}>Sửa</button>{archivePending === food.foodId ? <><button className="danger-button" disabled={busy} onClick={() => void archive(food)}>Xác nhận ngừng</button><button className="secondary" onClick={() => setArchivePending(undefined)}>Hủy</button></> : <button className="secondary" disabled={busy} onClick={() => setArchivePending(food.foodId)}>Ngừng sử dụng</button>}</div>
    </article>)}</div>
    <details className="nutrition-editor disclosure" open={Boolean(editing) || foods.length === 0}>
      <summary>{editing ? `Sửa ${editing.name}` : 'Thêm thực phẩm mới'}</summary>
      <h2>{editing ? `Sửa ${editing.name}` : 'Thêm thông tin dinh dưỡng'}</h2>
      <ValidatedForm className="stack-form nutrition-form" onSubmit={submit} check={data=>{
 const base=number(data,'baseGrams');
 for(const name of ['protein','carb','fat'])if(number(data,name)>base)return {name,message:'Lượng chất không thể lớn hơn khối lượng trên nhãn.'};
 }} key={editing?.foodId ?? 'new'}>
        <fieldset disabled={busy}>
          <label className="field">Tên thực phẩm<input name="name" required maxLength={160} placeholder="Ví dụ: ức gà" defaultValue={editing?.name} /></label>
          <div className="inline-form">
            <label className="field">Khối lượng trên nhãn <span>g</span><input name="baseGrams" required type="text" inputMode="decimal" data-decimals="3" min="0.001" step="0.001" defaultValue={editing ? Number(editing.baseMg) / 1000 : 100} /></label>
            <label className="field">Năng lượng <span>kcal</span><input name="calories" required type="text" inputMode="decimal" data-decimals="3" min="0" step="0.001" defaultValue={editing?.nutrition.energyMcal ? Number(editing.nutrition.energyMcal) / 1000 : undefined} /></label>
            <label className="field">Đạm <span>g</span><input name="protein" required type="text" inputMode="decimal" data-decimals="3" min="0" step="0.001" defaultValue={editing?.nutrition.proteinMg ? Number(editing.nutrition.proteinMg) / 1000 : undefined} /></label>
            <label className="field">Carb <span>g</span><input name="carb" required type="text" inputMode="decimal" data-decimals="3" min="0" step="0.001" defaultValue={editing?.nutrition.carbMg ? Number(editing.nutrition.carbMg) / 1000 : undefined} /></label>
            <label className="field">Chất béo <span>g</span><input name="fat" required type="text" inputMode="decimal" data-decimals="3" min="0" step="0.001" defaultValue={editing?.nutrition.fatMg ? Number(editing.nutrition.fatMg) / 1000 : undefined} /></label>
          </div>
          <label className="field">Nguồn thông tin<select name="provenance" defaultValue={editing?.provenance ?? 'user_confirmed_label'}><option value="user_confirmed_label">Nhãn sản phẩm tôi đã kiểm tra</option><option value="user_confirmed_recipe">Công thức tôi đã kiểm tra</option></select></label>
          <label className="field">Chất gây dị ứng<input name="allergens" placeholder="Phân cách bằng dấu phẩy" defaultValue={editing?.allergens?.join(', ')} /></label>
          <div className="inline-form"><button className="primary">{editing ? 'Lưu thay đổi' : 'Thêm thực phẩm'}</button>{editing && <button type="button" className="secondary" onClick={() => setEditing(undefined)}>Hủy</button>}</div>
        </fieldset>
      </ValidatedForm>
    </details>
  </>;
}
