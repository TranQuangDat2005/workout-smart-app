import { FormEvent, useEffect, useState } from 'react';
import { getProfile, ProfileInput, saveProfile } from './desktop/profile';
import WorkoutWorkspace from './features/workspace/WorkoutWorkspace';

const empty: ProfileInput = { displayName: '', goalType: 'maintain', calorieStrategy: 'suggested', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh' };

export default function App() {
  const [profile, setProfile] = useState<ProfileInput | null>();
  const [draft, setDraft] = useState<ProfileInput>(empty);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const load = () => { setError(''); setProfile(undefined); getProfile().then(p => { setProfile(p); if (p) setDraft(p); }).catch(e => { setError(String(e.message ?? e)); setProfile(null); }); };
  useEffect(load, []);
  async function submit(event: FormEvent) { event.preventDefault(); setSaving(true); setError(''); try { const saved = await saveProfile(draft); setProfile(saved); setDraft(saved); setEditing(false); } catch (e) { setError(String((e as Error).message ?? e)); } finally { setSaving(false); } }
  if (profile === undefined) return <main className="local-page"><p>Đang tải hồ sơ…</p></main>;
  if (profile && !editing) return <WorkoutWorkspace profile={profile} onEditProfile={()=>{setDraft(profile);setEditing(true)}} onProfileSaved={saved=>{setProfile(saved);setDraft(saved)}}/>;
  return <main className="local-page"><section className="local-card">
    <p className="eyebrow">WORKOUTSMART</p>
    <h1>{profile ? `Chào ${profile.displayName}` : 'Thiết lập hồ sơ cá nhân'}</h1>
    <p className="muted">Nhập thông tin cá nhân để thiết lập lịch tập và mục tiêu dinh dưỡng.</p>
    {error && <div role="alert" className="error">{error} <button type="button" onClick={load}>Thử lại</button></div>}
    <form onSubmit={submit}>
      <label>Tên hiển thị<input value={draft.displayName} maxLength={80} required onChange={e => setDraft({...draft,displayName:e.target.value})}/></label>
      <div className="grid"><label>Tuổi<input type="number" min="10" max="120" value={draft.age ?? ''} onChange={e => setDraft({...draft,age:e.target.value ? Number(e.target.value):undefined})}/></label>
      <label>Giới tính sinh học<select value={draft.sex ?? ''} onChange={e => setDraft({...draft,sex:(e.target.value || undefined) as ProfileInput['sex']})}><option value="">Chưa chọn</option><option value="male">Nam</option><option value="female">Nữ</option></select></label>
      <label>Chiều cao (cm)<input type="number" min="100" max="250" step="0.1" value={draft.heightCm ?? ''} onChange={e => setDraft({...draft,heightCm:e.target.value ? Number(e.target.value):undefined})}/></label>
      <label>Cân nặng (kg)<input type="number" min="20" max="500" step="0.1" value={draft.weightKg ?? ''} onChange={e => setDraft({...draft,weightKg:e.target.value ? Number(e.target.value):undefined})}/></label></div>
      <label>Mức vận động<select value={draft.activityLevel ?? ''} onChange={e => setDraft({...draft,activityLevel:(e.target.value || undefined) as ProfileInput['activityLevel']})}><option value="">Chưa chọn</option><option value="sedentary">Ít vận động</option><option value="light">Vận động nhẹ</option><option value="moderate">Vận động vừa</option><option value="active">Vận động nhiều</option><option value="very_active">Vận động rất nhiều</option></select></label>
      <label>Mục tiêu chính<select value={draft.goalType} onChange={e => setDraft({...draft,goalType:e.target.value as ProfileInput['goalType']})}><option value="maintain">Duy trì thể trạng</option><option value="weight_loss">Giảm mỡ</option><option value="muscle_gain">Tăng cơ</option><option value="endurance">Tăng sức bền</option></select></label>
      <fieldset><legend>Mục tiêu năng lượng</legend><label className="choice"><input type="radio" name="calorieStrategy" checked={(draft.calorieStrategy ?? 'suggested') === 'suggested'} onChange={() => setDraft({...draft,calorieStrategy:'suggested',customCalorieAdjustment:undefined})}/><span><strong>Nhận gợi ý cá nhân hóa</strong><small>Ứng dụng hoặc trợ lý AI sẽ đề xuất khi bạn hỏi; luôn xem trước và xác nhận trước khi áp dụng.</small></span></label><label className="choice"><input type="radio" name="calorieStrategy" checked={draft.calorieStrategy === 'custom'} onChange={() => setDraft({...draft,calorieStrategy:'custom'})}/><span><strong>Tự điều chỉnh</strong><small>Nhập mức cộng hoặc trừ so với TDEE, không dùng mức giảm cố định.</small></span></label></fieldset>
      {draft.calorieStrategy === 'custom' && <label>Điều chỉnh so với TDEE (kcal/ngày)<input type="number" min="-1000" max="1000" step="25" placeholder="Ví dụ: -275 hoặc +200" value={draft.customCalorieAdjustment ?? ''} onChange={e => setDraft({...draft,customCalorieAdjustment:e.target.value ? Number(e.target.value):undefined})}/><small className="hint">Số âm để giảm năng lượng, số dương để tăng. Hệ thống sẽ kiểm tra an toàn trước khi dùng.</small></label>}
      <button className="primary" disabled={saving}>{saving ? 'Đang lưu…' : profile ? 'Lưu thay đổi' : 'Bắt đầu'}</button>
    </form>
    {profile && <button type="button" className="secondary" onClick={()=>setEditing(false)}>Hủy</button>}
  </section></main>;
}
