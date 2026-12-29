import ValidatedForm from '../../components/ValidatedForm';
import { decimal } from '../../components/fieldValidation';
import { FormEvent, useEffect, useState } from 'react';
import { listFoodReferences, type FoodReferenceRecord } from '../../desktop/foodReferenceStore';
import { adjustPantry025, listPantry025, type PantryItem025 } from '../../desktop/pantry025';

export default function PantryInventoryWorkspace({ onNavigate }: { onNavigate?: (view: 'food-reference') => void }) {
  const [foods, setFoods] = useState<FoodReferenceRecord[]>([]);
  const [items, setItems] = useState<PantryItem025[]>([]);
  const [foodId, setFoodId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = async () => {
    try {
      const [nextFoods, nextItems] = await Promise.all([listFoodReferences(), listPantry025()]);
      setFoods(nextFoods); setItems(nextItems); setFoodId((current) => current || nextFoods[0]?.foodId || ''); setError('');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
  };
  useEffect(() => { void load(); }, []);

  async function adjust(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const grams = decimal(data.get('grams'));
    const direction = String(data.get('direction')) === 'remove' ? -1 : 1;
    const current = items.find((item) => item.foodId === foodId);
    const operationId = crypto.randomUUID();
    setBusy(true);
    try {
      await adjustPantry025({
        itemId: current?.itemId,
        foodId,
        deltaMg: Math.round(grams * 1000 * direction).toString(),
        expectedRevision: current?.revision,
        operationId,
        idempotencyKey: `pantry-adjust:${operationId}`,
        payloadVersion: 1,
        expiresOn: String(data.get('expiresOn') || '') || undefined,
        location: String(data.get('location') || '').trim() || undefined,
      });
      form.reset();
      await load();
      setNotice('Đã cập nhật số lượng trong kho.');
    } catch (caught) { setError(String((caught as Error).message ?? caught)); }
    finally { setBusy(false); }
  }

  const stock=items.find(i=>i.foodId===foodId);
  const foodName = (id: string) => foods.find((food) => food.foodId === id)?.name ?? id;
  return <>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="suggestion">{notice}</p>}
    <section className="nutrition-section pantry-inventory"><div className="section-heading"><div><p className="eyebrow">ĐANG CÓ</p><h2>Thực phẩm trong kho</h2></div></div>
      {items.length ? <div className="pantry-grid">{items.map((item) => <article className="exercise-card" key={item.itemId}>
        <span className="tag">Đã cập nhật</span><h2>{foodName(item.foodId)}</h2>
        <strong className="stock-value">{Number(item.stockMg) / 1000} g</strong><small>{item.expiresOn ? `Hạn dùng ${new Date(`${item.expiresOn}T12:00:00`).toLocaleDateString('vi-VN')}` : 'Chưa đặt hạn dùng'}{item.location ? ` · ${item.location}` : ''}</small>
        <button type="button" className="secondary" onClick={() => { setFoodId(item.foodId); document.getElementById('pantry-adjustment')?.scrollIntoView({ behavior: 'smooth' }); }}>Điều chỉnh</button>
      </article>)}</div> : <div className="empty-state"><p>Kho đang trống. Hãy chọn thực phẩm và nhập số lượng bên dưới.</p></div>}
    </section>
    <section className="panel"><h2>Điều chỉnh tồn kho</h2>
      {!foods.length ? <div className="empty-state"><p>Chưa có dữ liệu thực phẩm để nhập kho.</p><button className="primary" onClick={() => onNavigate?.('food-reference')}>Thêm dữ liệu thực phẩm</button></div> :
        <ValidatedForm key={foodId+":"+(stock?.revision??0)} check={data=>data.get("direction")==="remove"&&BigInt(Math.round(decimal(data.get("grams"))*1000))>BigInt(stock?.stockMg??"0")?{name:"grams",message:"Không đủ tồn kho. Hiện có "+Number(stock?.stockMg??0)/1000+" g."}:undefined} id="pantry-adjustment" className="inline-form" onSubmit={adjust}>
          <label className="field">Thực phẩm<select name="foodId" required value={foodId} onChange={(event) => setFoodId(event.target.value)}>{foods.map((food) => <option key={food.foodId} value={food.foodId}>{food.name}</option>)}</select></label>
          <label className="field">Thao tác<select name="direction"><option value="add">Nhập thêm</option><option value="remove">Lấy ra</option></select></label>
          <label className="field">Khối lượng <span>g</span><input name="grams" required type="text" inputMode="decimal" data-decimals="3" min="0.001" step="0.001" /></label>
          <label className="field">Hạn dùng <span>tùy chọn</span><input name="expiresOn" type="date" defaultValue={stock?.expiresOn??""} /></label>
          <label className="field">Vị trí <span>tùy chọn</span><input name="location" defaultValue={stock?.location??""} placeholder="Ví dụ: ngăn mát" /></label>
          <small className="form-note">Trong kho · {Number(stock?.stockMg??0)/1000} g</small><button className="primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi kho'}</button>
        </ValidatedForm>}
    </section>
  </>;
}
