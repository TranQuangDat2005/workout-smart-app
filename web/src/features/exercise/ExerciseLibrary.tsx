import Modal from '../../components/Modal';
import MuscleMap from './MuscleMap';
import ValidatedForm from '../../components/ValidatedForm';
import MaterialIcon from '../../components/MaterialIcon';
import { FormEvent, useRef, useMemo, useState } from 'react';
import {
  archiveCustomExercise,
  restoreCustomExercise,
  attachExerciseMedia,
  createCustomExercise,
  ExerciseInput,
  filterExercises,
  ScheduleState,
  updateCustomExercise,
} from '../../domain/schedule';
import { isNativeExerciseMedia, pickAndImportExerciseMedia } from '../../desktop/exerciseMedia';
import ExerciseCsvImport from './ExerciseCsvImport';

const empty: ExerciseInput = { name: '', muscleGroup: '', equipment: '', measureType: 'reps' };

export default function ExerciseLibrary({
  state,
  initialMuscle = '',
  onChange,
}: {
  state: ScheduleState;
  initialMuscle?: string;
  onChange: (next: ScheduleState) => Promise<void>;
}) {
  const editor = useRef<HTMLDetailsElement>(null);
  const [showMap, setShowMap] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filter, setFilter] = useState({
    query: '',
    muscleGroup: initialMuscle,
    equipment: '',
    measureType: '',
  });
  const [draft, setDraft] = useState<ExerciseInput>(empty);
  const [editingId, setEditingId] = useState('');
  const [error, setError] = useState('');
  const [deleted, setDeleted] = useState(false);
  const [undoId, setUndoId] = useState('');
  const [saving, setSaving] = useState(false);
  const archived = state.library.filter((item) => item.archivedAt && item.source === 'custom');
  const undo = archived.find((item) => item.id === undoId);
  const groups = useMemo(
    () =>
      [
        ...new Set(
          state.library.filter((item) => !item.archivedAt).map((item) => item.muscleGroup),
        ),
      ].sort(),
    [state.library],
  );
  const equipment = useMemo(
    () =>
      [
        ...new Set(state.library.filter((item) => !item.archivedAt).map((item) => item.equipment)),
      ].sort(),
    [state.library],
  );
  const visible = useMemo(
    () =>
      filterExercises(state.library, {
        query: filter.query,
        muscleGroup: filter.muscleGroup || undefined,
        equipment: filter.equipment || undefined,
        measureType: (filter.measureType || undefined) as 'reps' | 'duration' | undefined,
      }),
    [state.library, filter],
  );
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const next = editingId
        ? updateCustomExercise(state, editingId, draft)
        : createCustomExercise(state, draft);
      await onChange(next);
      if (editor.current) editor.current.open = false;
      setDraft(empty);
      setEditingId('');
      setDeleted(false);
      setFilter({ query: '', muscleGroup: '', equipment: '', measureType: '' });
    } catch (error) {
      setError(String((error as Error).message ?? error));
    } finally {
      setSaving(false);
    }
  }
  function edit(id: string) {
    const exercise = state.library.find((item) => item.id === id);
    if (!exercise) return;
    if (editor.current) editor.current.open = true;
    setEditingId(id);
    document.getElementById('library-name')?.focus();
    setDraft({
      name: exercise.name,
      muscleGroup: exercise.muscleGroup,
      equipment: exercise.equipment,
      measureType: exercise.measureType,
    });
  }
  async function toggleRemoved(id: string, restore = false) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onChange(restore ? restoreCustomExercise(state, id) : archiveCustomExercise(state, id));
      setUndoId(restore ? '' : id);
      if (restore && archived.length === 1) setDeleted(false);
      if (editingId === id) {
        setEditingId('');
        setDraft(empty);
      }
    } catch (error) {
      setError(String((error as Error).message ?? error));
    } finally {
      setSaving(false);
    }
  }
  async function addMedia(id: string) {
    setError('');
    try {
      const asset = await pickAndImportExerciseMedia();
      if (asset) await onChange(attachExerciseMedia(state, id, asset.id));
    } catch (error) {
      setError(String((error as Error).message ?? error));
    }
  }
  const title = editingId ? 'Sửa bài tập tùy chỉnh' : 'Tạo bài tập tùy chỉnh';
  return (
    <>
      <header>
        <p className="eyebrow">THƯ VIỆN</p>
        <h1>Kho bài tập</h1>
      </header>
      {error && !deleted && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <details ref={editor} className="panel library-create">
        <summary>{title}</summary>
        <ValidatedForm onSubmit={submit}>
          <label>
            Tên bài tập
            <input
              id="library-name"
              required
              maxLength={120}
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </label>
          <div className="grid">
            <label>
              Nhóm cơ
              <input
                required
                maxLength={80}
                value={draft.muscleGroup}
                onChange={(event) => setDraft({ ...draft, muscleGroup: event.target.value })}
              />
            </label>
            <label>
              Dụng cụ
              <input
                required
                maxLength={80}
                value={draft.equipment}
                onChange={(event) => setDraft({ ...draft, equipment: event.target.value })}
              />
            </label>
          </div>
          <label>
            Kiểu đo
            <select
              value={draft.measureType}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  measureType: event.target.value as ExerciseInput['measureType'],
                })
              }
            >
              <option value="reps">Số lần</option>
              <option value="duration">Thời lượng</option>
            </select>
          </label>
          <button disabled={saving} className="primary">
            {editingId ? 'Lưu bài tập' : 'Tạo bài tập'}
          </button>
          {editingId && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEditingId('');
                setDraft(empty);
                if (editor.current) editor.current.open = false;
              }}
            >
              Hủy sửa
            </button>
          )}
        </ValidatedForm>
      </details>
      <section className="panel exercise-library-filters">
        <div className="library-tabs">
          <button
            className="secondary"
            aria-pressed={!deleted}
            onClick={() => {
              setDeleted(false);
              setError('');
            }}
          >
            Trong kho ({state.library.filter((item) => !item.archivedAt).length})
          </button>
          <button
            className="secondary"
            aria-pressed={deleted}
            onClick={() => {
              setDeleted(true);
              setError('');
            }}
          >
            <MaterialIcon name="delete" />
            Đã xóa ({archived.length})
          </button>
        </div>
        {deleted ? (
          <p className="muted">
            {archived.length
              ? 'Bài đã xóa vẫn được giữ trong lịch và lịch sử tập.'
              : 'Chưa có bài nào bị xóa.'}
          </p>
        ) : (
          <>
            <input
              className="search"
              aria-label="Tìm bài tập trong kho"
              placeholder="Tìm theo tên, nhóm cơ hoặc dụng cụ"
              value={filter.query}
              onChange={(event) => setFilter({ ...filter, query: event.target.value })}
            />
            <>
              <div className="plan-switch">
                <button type="button" aria-pressed={showMap} onClick={() => setShowMap(!showMap)}>
                  Nhóm cơ
                </button>
                <button
                  type="button"
                  aria-pressed={showFilters}
                  onClick={() => setShowFilters(!showFilters)}
                >
                  Bộ lọc
                </button>
              </div>
              <Modal
                open={showMap}
                title="Chọn nhóm cơ"
                onClose={() => setShowMap(false)}
                footer={
                  <button className="primary" onClick={() => setShowMap(false)}>
                    Xem {visible.length} bài tập
                  </button>
                }
              >
                <p className="muted">
                  {groups.length
                    ? 'Chạm vào điểm xanh để lọc bài trong kho.'
                    : 'Hãy thêm bài vào kho để chọn nhóm cơ.'}
                </p>
                <MuscleMap
                  groups={groups}
                  selected={filter.muscleGroup}
                  onSelect={(muscleGroup) => setFilter({ ...filter, muscleGroup })}
                />
              </Modal>
              {(filter.muscleGroup || filter.equipment || filter.measureType) && (
                <button
                  className="secondary"
                  type="button"
                  onClick={() =>
                    setFilter({ ...filter, muscleGroup: '', equipment: '', measureType: '' })
                  }
                >
                  Xóa bộ lọc {filter.muscleGroup} · {visible.length} bài
                </button>
              )}
            </>
            {showFilters && (
              <div className="grid exercise-library-fields">
                <label>
                  Nhóm cơ
                  <select
                    value={filter.muscleGroup}
                    onChange={(event) => setFilter({ ...filter, muscleGroup: event.target.value })}
                  >
                    <option value="">Tất cả</option>
                    {groups.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Dụng cụ
                  <select
                    value={filter.equipment}
                    onChange={(event) => setFilter({ ...filter, equipment: event.target.value })}
                  >
                    <option value="">Tất cả</option>
                    {equipment.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Kiểu đo
                  <select
                    value={filter.measureType}
                    onChange={(event) => setFilter({ ...filter, measureType: event.target.value })}
                  >
                    <option value="">Tất cả</option>
                    <option value="reps">Số lần</option>
                    <option value="duration">Thời lượng</option>
                  </select>
                </label>
              </div>
            )}
          </>
        )}
      </section>
      {error && deleted && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="library-grid" role="list">
        {(deleted ? archived : visible).map((exercise) => (
          <article className="exercise-card" role="listitem" key={exercise.id}>
            <span className="tag">{exercise.muscleGroup}</span>
            <h3>{exercise.name}</h3>
            <p>{exercise.equipment}</p>
            <small>
              {exercise.measureType === 'reps' ? 'Theo số lần' : 'Theo thời gian'} ·{' '}
              {exercise.source === 'custom' ? 'Tùy chỉnh' : 'Hệ thống'}
              {exercise.mediaId ? ' · Có media' : ''}
            </small>
            {exercise.source === 'custom' && (
              <div className="campaign-actions">
                {deleted ? (
                  <button
                    disabled={saving}
                    className="secondary"
                    aria-label={'Khôi phục ' + exercise.name}
                    onClick={() => void toggleRemoved(exercise.id, true)}
                  >
                    <MaterialIcon name="undo" /> Khôi phục
                  </button>
                ) : (
                  <>
                    <button
                      className="secondary"
                      aria-label={'Sửa ' + exercise.name}
                      onClick={() => {
                        edit(exercise.id);
                        document.getElementById('library-name')?.focus();
                      }}
                    >
                      <MaterialIcon name="edit" /> Sửa
                    </button>
                    {isNativeExerciseMedia() && (
                      <button className="secondary" onClick={() => addMedia(exercise.id)}>
                        Chọn media {exercise.name}
                      </button>
                    )}
                    <button
                      disabled={saving}
                      className="secondary remove-exercise"
                      aria-label={'Xóa khỏi kho ' + exercise.name}
                      onClick={() => void toggleRemoved(exercise.id)}
                    >
                      <MaterialIcon name="delete" /> Xóa khỏi kho
                    </button>
                  </>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      {undo && !deleted && (
        <div className="undo-exercise" role="status">
          <span>Đã xóa “{undo.name}” khỏi kho. Lịch tập hiện có vẫn giữ nguyên.</span>
          <button
            className="secondary"
            disabled={saving}
            onClick={() => void toggleRemoved(undo.id, true)}
          >
            Hoàn tác
          </button>
        </div>
      )}
      <ExerciseCsvImport state={state} onChange={onChange} />
    </>
  );
}
