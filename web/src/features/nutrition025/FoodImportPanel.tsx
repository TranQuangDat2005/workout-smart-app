import { useRef, useState } from 'react';
import { readSheet } from 'read-excel-file/browser';
import { listFoodReferences, upsertFoodReference } from '../../desktop/foodReferenceStore';
import {
  foodImportDraft,
  foodImportNameKey,
  parseFoodDelimitedText,
  parseFoodImportRows,
  type FoodImportCell,
  type FoodImportIssue,
  type FoodImportRow,
} from '../../domain/feature025/foodImport';

interface ImportPreview {
  readonly fileName: string;
  readonly rows: FoodImportRow[];
  readonly issues: FoodImportIssue[];
}

const MAX_FILE_SIZE = 2 * 1024 * 1024;

function readTextFile(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Không thể đọc file.'));
    reader.readAsText(file);
  });
}

export default function FoodImportPanel({
  onImported,
}: {
  onImported: () => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function choose(file?: File) {
    if (!file || busy) return;
    setPreview(undefined);
    setBusy(true);
    setNotice(''); setError('');
    try {
      if (file.size === 0) throw new Error('Tệp trống. Hãy chọn tệp có dữ liệu thực phẩm.');
      if (file.size > MAX_FILE_SIZE) throw new Error('File vượt quá giới hạn 2 MiB.');
      const extension = file.name.split('.').pop()?.toLocaleLowerCase();
      const parsed = extension === 'xlsx'
        ? parseFoodImportRows(await readSheet(file) as FoodImportCell[][])
        : extension === 'csv' || extension === 'tsv'
          ? parseFoodDelimitedText(await readTextFile(file))
          : { rows: [], issues: [{ message: 'Chỉ hỗ trợ file CSV, TSV hoặc XLSX.' }] };
      const existingNames = new Set((await listFoodReferences('', true)).map((food) => foodImportNameKey(food.name)));
      const issues = [...parsed.issues];
      const rows = parsed.rows.filter((row) => {
        if (!existingNames.has(foodImportNameKey(row.name))) return true;
        issues.push({ sourceRow: row.sourceRow, message: `Tên món “${row.name}” đã tồn tại.` });
        return false;
      });
      setPreview({ fileName: file.name, rows, issues });
    } catch (caught) {
      setPreview(undefined);
      setError(String((caught as Error).message ?? caught));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function confirmImport() {
    if (!preview?.rows.length) return;
    setBusy(true); setError(''); setNotice('');
    let imported = 0;
    const failures: FoodImportIssue[] = [];
    for (const row of preview.rows) {
      try {
        await upsertFoodReference({ draft: foodImportDraft(row) });
        imported += 1;
      } catch (caught) {
        failures.push({ sourceRow: row.sourceRow, message: `${row.name}: ${String((caught as Error).message ?? caught)}` });
      }
    }
    try {
      await onImported();
      setPreview(undefined);
      setNotice(`Đã nhập ${imported} thực phẩm.${preview.issues.length ? ` Bỏ qua ${preview.issues.length} dòng cần sửa.` : ''}`);
      if (failures.length) setError(failures.map((failure) => `Dòng ${failure.sourceRow}: ${failure.message}`).join(' · '));
    } catch (caught) {
      setError(`Đã ghi ${imported} thực phẩm nhưng không thể tải lại danh sách: ${String((caught as Error).message ?? caught)}`);
    } finally {
      setBusy(false);
    }
  }

  return <details className="nutrition-import disclosure" open={Boolean(busy || preview || notice || error)}>
    <summary>Nhập từ CSV hoặc Excel</summary>
    <div className="nutrition-import-body">
      <div className="section-heading">
        <div><h2>Nhập danh sách thực phẩm</h2><p className="muted">CSV/TSV hoặc XLSX, tối đa 2 MiB. Hãy thay dòng minh họa bằng số liệu đã kiểm tra trên nhãn thực phẩm.</p></div>
      </div>
      <div className="import-actions">
        <a className="secondary button-with-icon" href="/mau-du-lieu-thuc-pham.csv" download>Tải tệp CSV mẫu</a>
        <button type="button" className="secondary" disabled={busy} onClick={() => inputRef.current?.click()}>Chọn file</button>
      </div>
      <input ref={inputRef} disabled={busy} className="visually-hidden" type="file" aria-label="Chọn file thực phẩm" accept=".csv,.tsv,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void choose(event.target.files?.[0])}/>
      {notice && <p role="status" className="suggestion">{notice}</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {preview && <div className="nutrition-import-preview">
        <p><strong>{preview.fileName}</strong> · {preview.rows.length} dòng hợp lệ · {preview.issues.length} dòng cần sửa</p>
        {preview.rows.length > 0 && <div className="nutrition-import-table"><table>
          <thead><tr><th>Dòng</th><th>Tên món</th><th>Gram/ml</th><th>Protein</th><th>Carb</th><th>Fat</th><th>Calo</th></tr></thead>
          <tbody>{preview.rows.slice(0, 20).map((row) => <tr key={`${row.sourceRow}-${row.name}`}><td>{row.sourceRow}</td><td>{row.name}</td><td>{row.baseAmount}</td><td>{row.protein}</td><td>{row.carb}</td><td>{row.fat}</td><td>{row.calories}</td></tr>)}</tbody>
        </table></div>}
        {preview.rows.length > 20 && <p className="muted">Đang hiển thị 20 dòng đầu tiên.</p>}
        {preview.issues.length > 0 && <div className="import-issues" role="alert"><strong>Dòng cần sửa</strong><ul>{preview.issues.slice(0, 10).map((issue, index) => <li key={`${issue.sourceRow ?? 0}-${index}`}>{issue.sourceRow ? `Dòng ${issue.sourceRow}: ` : ''}{issue.message}</li>)}</ul>{preview.issues.length > 10 && <p>Và {preview.issues.length - 10} lỗi khác.</p>}</div>}
        <div className="import-actions"><button type="button" className="primary" disabled={busy || preview.rows.length === 0} onClick={() => void confirmImport()}>{busy ? 'Đang nhập…' : `Nhập ${preview.rows.length} dòng hợp lệ`}</button><button type="button" className="secondary" disabled={busy} onClick={() => setPreview(undefined)}>Hủy</button></div>
      </div>}
    </div>
  </details>;
}
