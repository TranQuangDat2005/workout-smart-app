import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { previewExerciseCsv } from '../../domain/exerciseCsv';
import { previewWeeklyScheduleCsv } from '../../domain/weeklyScheduleCsv';
import type { ScheduleState } from '../../domain/schedule';
import './exercise-csv.css';

function buildPreview(text:string,state:ScheduleState,weekly:boolean) {
  if (weekly) {
    const result = previewWeeklyScheduleCsv(text,state);
    return {...result,rows:result.rows.map(row=>({
      line:row.line,cells:[row.day,row.name,row.sets,row.target,`${row.restSeconds} giây`],
    }))};
  }
  const result = previewExerciseCsv(text,state);
  return {...result,rows:result.rows.map(row=>({
    line:row.line,cells:[row.name,row.muscleGroup,row.equipment,row.measureType==='reps' ? 'Số lần' : 'Thời lượng'],
  }))};
}

export default function ExerciseCsvImport({state,onChange,weekly=false}:{
  state:ScheduleState;
  onChange:(next:ScheduleState)=>Promise<void>;
  weekly?:boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file,setFile] = useState<{name:string;text:string}>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const preview = useMemo(()=>{
    if (!file) return undefined;
    try { return {draft:buildPreview(file.text,state,weekly)}; }
    catch (cause) { return {error:(cause as Error).message}; }
  },[file,state,weekly]);
  const draft = preview?.draft;
  const columns = weekly
    ? ['Ngày tập','Tên bài tập','Số hiệp','Chỉ tiêu','Thời gian nghỉ']
    : ['Tên bài tập','Nhóm cơ','Dụng cụ','Kiểu đo'];

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const selected = input.files?.[0];
    input.value = '';
    if (!selected) return;
    setBusy(true);
    setFile(undefined);
    setError('');
    setNotice('');
    try {
      if (!/\.csv$/iu.test(selected.name)) throw new Error('Hãy chọn tệp có đuôi .csv.');
      if (selected.size === 0) throw new Error('Tệp trống. Hãy chọn CSV có dữ liệu bài tập.');
      if (selected.size > 2 * 1024 * 1024) throw new Error('Tệp vượt quá giới hạn 2 MiB.');
      let text: string;
      try { text = new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer()); }
      catch { throw new Error('Không đọc được tệp. Hãy lưu dưới dạng CSV UTF-8 rồi thử lại.'); }
      setFile({name:selected.name,text});
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  async function confirm() {
    if (busy || !draft?.rows.length) return;
    setBusy(true);
    setError('');
    try {
      await onChange(draft.next);
      const destination = weekly ? ' vào lịch tuần' : '';
      setNotice(`Đã nhập ${draft.rows.length} bài tập${destination}.${draft.issues.length ? ` Đã bỏ qua ${draft.issues.length} dòng.` : ''}`);
      setFile(undefined);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  return <details className="panel disclosure exercise-csv">
    <summary>{weekly ? 'Nhập lịch tuần từ CSV' : 'Nhập bài tập từ CSV'}</summary>
    <div className="exercise-csv-body" aria-busy={busy}>
      {weekly
        ? <p>Dùng tên bài đã có trong Kho. Mỗi dòng điền <strong>Số lần</strong> hoặc <strong>Thời lượng (giây)</strong>. Các bài hợp lệ sẽ được thêm vào lịch của ngày tương ứng.</p>
        : <p>Mỗi dòng là một bài tập. Chọn <strong>Số lần</strong> hoặc <strong>Thời lượng</strong> ở cột Kiểu đo.</p>}
      <a href={weekly ? '/mau-lich-tap-tuan.csv' : '/mau-kho-bai-tap.csv'} download>Tải tệp CSV mẫu</a>
      <button type="button" className="secondary exercise-csv-picker" disabled={busy}
        onClick={()=>inputRef.current?.click()}>Chọn tệp CSV</button>
      <input ref={inputRef} className="visually-hidden" tabIndex={-1} aria-label={weekly ? 'Chọn tệp CSV lịch tuần' : 'Chọn tệp CSV bài tập'}
        type="file" accept=".csv,text/csv" onChange={event=>void choose(event)} disabled={busy}/>
      {(error || preview?.error) && <p className="error" role="alert">{error || preview?.error}</p>}
      {notice && <p role="status" className="suggestion">{notice}</p>}
      {draft && <>
        <p><strong>{file?.name}</strong> · {draft.rows.length} bài hợp lệ · {draft.issues.length} dòng bỏ qua</p>
        {weekly && draft.rows.length > 0 && <p className="weekly-csv-scroll-hint">Cuộn ngang bảng để xem thời gian nghỉ.</p>}
        {!!draft.rows.length && <div className={weekly ? 'exercise-csv-table weekly-csv-table' : 'exercise-csv-table'}
          role="region" aria-label={weekly ? 'Xem trước lịch tuần' : 'Xem trước bài tập'} tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Dòng</th>{columns.map(column=><th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>{draft.rows.map(row=><tr key={row.line}>
              <td>{row.line}</td>{row.cells.map((cell,index)=><td key={columns[index]}>{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>}
        {!!draft.issues.length && <div className="exercise-csv-issues">
          <h3>Các dòng sẽ bỏ qua</h3>
          <ul>{draft.issues.map(issue=><li key={issue.line}>Dòng {issue.line}: {issue.message}</li>)}</ul>
        </div>}
        <div className="modal-actions">
          <button type="button" className="secondary" disabled={busy} onClick={()=>{setFile(undefined);setError('');}}>Hủy xem trước</button>
          <button type="button" className="primary" disabled={busy || !draft.rows.length} onClick={()=>void confirm()}>{busy ? 'Đang lưu…' : `Nhập ${draft.rows.length} bài tập`}</button>
        </div>
      </>}
    </div>
  </details>;
}
