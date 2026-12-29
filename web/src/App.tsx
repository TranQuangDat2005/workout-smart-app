import { FormEvent, useEffect, useState } from 'react';
import { getProfile, ProfileInput, saveProfile } from './desktop/profile';
import { profileErrors, validProfile, type ProfileErrors } from './domain/profileRules';
import WorkoutWorkspace from './features/workspace/WorkoutWorkspace';
import './profile.css';

const empty = {
  displayName: '',
  goalType: '',
  age: '',
  heightCm: '',
  weightKg: '',
  sex: '',
  activityLevel: '',
  calorieStrategy: 'suggested',
  customCalorieAdjustment: '',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh',
};
function draftFrom(p: ProfileInput | null) {
  if (!p || typeof p !== 'object') return empty;
  const errors = profileErrors(p);
  const oldPlaceholder =
    p.displayName === 'Thành viên' &&
    p.age == null &&
    p.weightKg == null &&
    p.heightCm == null &&
    p.sex == null &&
    p.activityLevel == null;
  return {
    ...empty,
    displayName: oldPlaceholder || typeof p.displayName !== 'string' ? '' : p.displayName,
    goalType: oldPlaceholder || errors.goalType ? '' : p.goalType,
    age: String(p.age ?? ''),
    heightCm: String(p.heightCm ?? ''),
    weightKg: String(p.weightKg ?? ''),
    sex: errors.sex ? '' : (p.sex ?? ''),
    activityLevel: errors.activityLevel ? '' : (p.activityLevel ?? ''),
    calorieStrategy: p.calorieStrategy === 'custom' ? 'custom' : 'suggested',
    customCalorieAdjustment: String(p.customCalorieAdjustment ?? ''),
    timezone: errors.timezone ? empty.timezone : p.timezone,
  };
}
const decimal = (s: string) =>
  /^\d+(?:[.,]\d)?$/.test(s.trim()) ? Number(s.trim().replace(',', '.')) : undefined;
export default function App() {
  const [profile, setProfile] = useState<ProfileInput | null>();
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const load = () => {
    setError('');
    setProfile(undefined);
    getProfile()
      .then((p) => {
        setProfile(p);
        setDraft(draftFrom(p));
      })
      .catch((e) => setError(String(e.message ?? e)));
  };
  useEffect(load, []);
  if (profile === undefined)
    return (
      <main className="local-page">
        {error ? (
          <section className="local-card">
            <p role="alert">{error}</p>
            <button className="primary" onClick={load}>
              Thử lại
            </button>
          </section>
        ) : (
          <p>Đang tải hồ sơ…</p>
        )}
      </main>
    );
  const complete = validProfile(profile);
  if (profile && complete && !editing)
    return (
      <WorkoutWorkspace
        profile={profile}
        onEditProfile={() => {
          setDraft(draftFrom(profile));
          setEditing(true);
          setError('');
          setTouched({});
          setSubmitted(false);
        }}
        onProfileSaved={setProfile}
      />
    );
  const candidate = {
    ...draft,
    age: /^\d+$/.test(draft.age.trim()) ? Number(draft.age) : undefined,
    heightCm: decimal(draft.heightCm),
    weightKg: decimal(draft.weightKg),
    customCalorieAdjustment:
      draft.calorieStrategy === 'custom' && draft.customCalorieAdjustment.trim()
        ? Number(draft.customCalorieAdjustment)
        : undefined,
  };
  const errors = profileErrors(candidate);
  type Field = keyof ProfileErrors;
  const feedback = (key: Field) => (submitted || touched[key]) && errors[key];
  const field = (key: Field) => ({
    name: key,
    value: draft[key],
    required: true,
    disabled: saving,
    'aria-invalid': !!feedback(key),
    'aria-describedby': feedback(key) ? 'profile-' + key : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setError('');
      setDraft({ ...draft, [key]: e.target.value });
    },
    onBlur: () => setTouched((old) => ({ ...old, [key]: true })),
  });
  const message = (key: Field) =>
    feedback(key) ? (
      <small className="field-issue" id={'profile-' + key}>
        {errors[key]}
      </small>
    ) : null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSubmitted(true);
    setError('');
    const invalid = Object.keys(errors)[0];
    if (invalid) {
      const target = event.currentTarget.elements.namedItem(invalid);
      if (target instanceof HTMLElement) {
        const more = target.closest('details');
        if (more) more.open = true;
        target.focus();
      }
      return;
    }
    setSaving(true);
    try {
      // All required values and enum choices have been checked by the shared rules.
      const saved = await saveProfile(candidate as ProfileInput);
      setProfile(saved);
      setEditing(false);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="local-page profile-page">
      <section className="local-card profile-setup">
        <div>
          <p className="eyebrow">WORKOUTSMART</p>
          <h1>{editing ? 'Sửa hồ sơ' : profile ? 'Hoàn tất hồ sơ' : 'Thiết lập hồ sơ cá nhân'}</h1>
          <p className="muted">
            {profile && !complete
              ? 'Hãy bổ sung các thông tin còn thiếu. Lịch tập và lịch sử của bạn vẫn được giữ nguyên.'
              : 'Nhập đủ thông tin để ứng dụng tính nhu cầu năng lượng và cá nhân hóa lịch tập.'}
          </p>
        </div>
        <form noValidate onSubmit={submit}>
          <div className="profile-pair">
            <div>
              <label>
                Tên hiển thị
                <input
                  {...field('displayName')}
                  maxLength={80}
                  autoComplete="nickname"
                  placeholder="Tên của bạn"
                />
              </label>
              {message('displayName')}
            </div>
            <div>
              <label>
                Mục tiêu chính
                <select aria-label="Mục tiêu chính" {...field('goalType')}>
                  <option value="">Chọn mục tiêu</option>
                  <option value="maintain">Duy trì thể trạng</option>
                  <option value="weight_loss">Giảm mỡ</option>
                  <option value="muscle_gain">Tăng cơ</option>
                  <option value="endurance">Tăng sức bền</option>
                </select>
              </label>
              {message('goalType')}
            </div>
          </div>
          <h2>Chỉ số cơ thể và vận động</h2>
          <div className="profile-pair">
            <div>
              <label>
                Tuổi
                <input {...field('age')} inputMode="numeric" placeholder="10–120" />
              </label>
              {message('age')}
            </div>
            <div>
              <label>
                Giới tính sinh học
                <select aria-label="Giới tính sinh học" {...field('sex')}>
                  <option value="">Chọn giới tính</option>
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                </select>
              </label>
              {message('sex')}
            </div>
            <div>
              <label>
                Chiều cao (cm)
                <input {...field('heightCm')} inputMode="decimal" placeholder="100–250" />
              </label>
              {message('heightCm')}
            </div>
            <div>
              <label>
                Cân nặng (kg)
                <input {...field('weightKg')} inputMode="decimal" placeholder="20–500" />
              </label>
              {message('weightKg')}
            </div>
          </div>
          <div>
            <label>
              Mức vận động
              <select aria-label="Mức vận động" {...field('activityLevel')}>
                <option value="">Chọn mức vận động</option>
                <option value="sedentary">Ít vận động</option>
                <option value="light">Vận động nhẹ</option>
                <option value="moderate">Vận động vừa</option>
                <option value="active">Vận động nhiều</option>
                <option value="very_active">Vận động rất nhiều</option>
              </select>
            </label>
            {message('activityLevel')}
          </div>
          <details className="more-options" open={draft.calorieStrategy === 'custom' || undefined}>
            <summary>Điều chỉnh năng lượng · Tùy chọn</summary>
            <fieldset disabled={saving}>
              <legend>Mục tiêu năng lượng</legend>
              <label className="choice">
                <input
                  type="radio"
                  name="calorieStrategy"
                  checked={draft.calorieStrategy === 'suggested'}
                  onChange={() =>
                    setDraft({
                      ...draft,
                      calorieStrategy: 'suggested',
                      customCalorieAdjustment: '',
                    })
                  }
                />
                <span>
                  <strong>Nhận gợi ý cá nhân hóa</strong>
                  <small>Bạn xem trước và xác nhận trước khi áp dụng.</small>
                </span>
              </label>
              <label className="choice">
                <input
                  type="radio"
                  name="calorieStrategy"
                  checked={draft.calorieStrategy === 'custom'}
                  onChange={() => setDraft({ ...draft, calorieStrategy: 'custom' })}
                />
                <span>
                  <strong>Tự điều chỉnh</strong>
                  <small>Nhập mức cộng hoặc trừ so với TDEE.</small>
                </span>
              </label>
            </fieldset>
            {draft.calorieStrategy === 'custom' && (
              <>
                <label>
                  Điều chỉnh so với TDEE (kcal/ngày)
                  <input
                    {...field('customCalorieAdjustment')}
                    type="number"
                    min="-1000"
                    max="1000"
                    step="any"
                    placeholder="Ví dụ -275 hoặc 200"
                  />
                </label>
                {message('customCalorieAdjustment')}
              </>
            )}
          </details>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {submitted && Object.keys(errors).length > 0 && (
            <p role="alert" className="field-issue">
              Kiểm tra {Object.keys(errors).length} trường được đánh dấu.
            </p>
          )}
          <div className="profile-actions">
            {editing && complete && (
              <button
                disabled={saving}
                type="button"
                className="secondary"
                onClick={() => setEditing(false)}
              >
                Hủy
              </button>
            )}
            <button className="primary" disabled={saving}>
              {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Bắt đầu'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
