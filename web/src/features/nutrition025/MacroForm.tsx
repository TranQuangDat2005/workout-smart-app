import { useState, type FormEvent } from 'react';
import ValidatedForm from '../../components/ValidatedForm';
import { decimal } from '../../components/fieldValidation';
import type { TargetRevision025 } from '../../desktop/meal025';

export default function MacroForm({
  target,
  save,
  busy,
}: {
  target?: TargetRevision025 | null;
  save: (e: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
}) {
  const [ratios, setRatios] = useState({
    protein: String((target?.pBp ?? 3000) / 100),
    carb: String((target?.cBp ?? 4000) / 100),
    fat: String((target?.fBp ?? 3000) / 100),
  });
  const fields = [
    ['protein', 'Đạm'],
    ['carb', 'Carb'],
    ['fat', 'Béo'],
  ] as const;
  const basisPoints = Object.values(ratios).map((n) => Math.round(decimal(n) * 100));
  const total = basisPoints.reduce((sum, n) => sum + n, 0);
  const valid = total === 10000 && basisPoints.every((n) => n >= 0 && n <= 10000);
  const show = (bp: number) => (bp / 100).toLocaleString('vi-VN') + '%';
  return (
    <ValidatedForm
      className="inline-form"
      onSubmit={save}
      check={() =>
        valid ? undefined : { name: 'protein', message: 'Tổng đạm, carb và béo phải bằng 100%.' }
      }
    >
      <label className="field">
        Điều chỉnh so với mức duy trì <span>kcal</span>
        <input
          name="adjustment"
          required
          type="number"
          defaultValue={Number(target?.adjustmentMcal ?? 0) / 1000}
          step="0.001"
          min="-1000"
          max="1000"
        />
      </label>
      {fields.map(([name, label]) => (
        <label className="field" key={name}>
          {label} <span>%</span>
          <input
            name={name}
            required
            type="text"
            inputMode="decimal"
            data-decimals="2"
            min="0"
            max="100"
            value={ratios[name]}
            onChange={(e) => setRatios({ ...ratios, [name]: e.target.value })}
          />
        </label>
      ))}
      <small aria-live="polite" className="form-note" data-invalid={!valid}>
        {!Number.isFinite(total)
          ? 'Nhập đủ cả ba tỷ lệ.'
          : valid
            ? 'Tổng tỷ lệ 100%'
            : 'Tổng ' +
              show(total) +
              (total < 10000 ? ' · Còn thiếu ' : ' · Vượt ') +
              show(Math.abs(total - 10000))}
      </small>
      <button className="primary" disabled={busy}>
        Lưu mục tiêu
      </button>
    </ValidatedForm>
  );
}
