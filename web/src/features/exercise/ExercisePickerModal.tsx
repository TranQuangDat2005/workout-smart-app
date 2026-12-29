import ValidatedForm from '../../components/ValidatedForm';
import MaterialIcon from '../../components/MaterialIcon';
import { FormEvent, useMemo, useState } from 'react';
import Modal from '../../components/Modal';
import { createCustomExercise, ExerciseInput, filterExercises, ScheduleState } from '../../domain/schedule';

const emptyDraft: ExerciseInput = { name: '', muscleGroup: '', equipment: '', measureType: 'reps' };

interface Props {
  open: boolean;
  dayTitle: string;
  state: ScheduleState;
  onClose: () => void;
  onSelect: (exerciseId: string) => Promise<void>;
  onCreateAndSelect: (next: ScheduleState, exerciseId: string) => Promise<void>;
}

export default function ExercisePickerModal({ open, dayTitle, state, onClose, onSelect, onCreateAndSelect }: Props) {
  const [query, setQuery] = useState('');
  const [measureType, setMeasureType] = useState<'' | 'reps' | 'duration'>('');
  const [saving,setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<ExerciseInput>(emptyDraft);
  const [error, setError] = useState('');
  const visible = useMemo(() => filterExercises(state.library, { query, measureType: measureType || undefined }), [state.library, query, measureType]);

  function close() {
    setQuery(''); setMeasureType(''); setCreating(false); setDraft(emptyDraft); setError(''); onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if(saving)return;
    setSaving(true);
    try {
      setError('');
      const next = createCustomExercise(state, draft);
      const created = next.library[next.library.length - 1];
      await onCreateAndSelect(next, created.id);
      close();
    } catch (cause) { setError(String((cause as Error).message ?? cause)); } finally {setSaving(false);}
  }

  async function select(exerciseId: string) {
    if(saving)return;
    setSaving(true);
    setError('');
    try {
      await onSelect(exerciseId);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {setSaving(false);}
  }

  return <Modal open={open} title={`Thêm bài tập vào ${dayTitle}`} onClose={close} size="lg">
    {error && <p className="error" role="alert">{error}</p>}
    {!creating ? <>
      <div className="exercise-picker-toolbar">
        <input autoFocus aria-label="Tìm bài tập" placeholder="Tìm theo tên, nhóm cơ hoặc dụng cụ" value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label="Lọc kiểu đo" value={measureType} onChange={event => setMeasureType(event.target.value as typeof measureType)}>
          <option value="">Tất cả kiểu đo</option><option value="reps">Số lần</option><option value="duration">Thời lượng</option>
        </select>
        <button type="button" className="primary button-with-icon" disabled={saving} onClick={() => {
        setError('');
        setDraft(prev=>prev.name ? prev : {...prev,name:query.trim(),measureType:measureType||prev.measureType});
        setCreating(true);
      }}><MaterialIcon name="add"/>Tạo bài tập mới</button>
      </div>
      <p className="muted exercise-picker-count">{visible.length} bài tập trong kho · chọn một bài để thêm ngay</p>
      <div className="exercise-picker-list" role="list">
        {visible.map(exercise => <button type="button" disabled={saving} className="exercise-picker-item" role="listitem" key={exercise.id} onClick={() => void select(exercise.id)}>
          <span><strong>{exercise.name}</strong><small>{exercise.muscleGroup} · {exercise.equipment}</small></span><span className="tag">{exercise.measureType === 'reps' ? 'Số lần' : 'Thời lượng'}</span>
        </button>)}
        {!visible.length && <p className="empty">Không tìm thấy bài tập phù hợp. Bạn có thể tạo bài mới.</p>}
      </div>
    </> : <ValidatedForm className="exercise-picker-create" onSubmit={submit}>
      <p className="muted">Bài mới sẽ được lưu vào Kho bài tập và thêm vào {dayTitle} sau khi lưu.</p>
      <label>Tên bài tập<input autoFocus required maxLength={120} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
      <div className="grid"><label>Nhóm cơ<input required maxLength={80} value={draft.muscleGroup} onChange={event => setDraft({ ...draft, muscleGroup: event.target.value })} /></label><label>Dụng cụ<input required maxLength={80} value={draft.equipment} onChange={event => setDraft({ ...draft, equipment: event.target.value })} /></label></div>
      <label>Kiểu đo<select value={draft.measureType} onChange={event => setDraft({ ...draft, measureType: event.target.value as ExerciseInput['measureType'] })}><option value="reps">Số lần</option><option value="duration">Thời lượng</option></select></label>
      <div className="modal-actions"><button type="button" className="secondary" disabled={saving} onClick={() => {setCreating(false);setError('');}}>Quay lại kho</button><button className="primary" disabled={saving}>Lưu và thêm vào lịch</button></div>
    </ValidatedForm>}
  </Modal>;
}
