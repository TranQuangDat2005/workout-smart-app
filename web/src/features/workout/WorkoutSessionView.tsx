import ValidatedForm from '../../components/ValidatedForm';
import { decimal } from '../../components/fieldValidation';
import MaterialIcon from '../../components/MaterialIcon';
import { useEffect, useState } from 'react';
import { Exercise } from '../../domain/schedule';
import {
  completeSession,
  CompletedSet,
  focusExercise,
  nextSetNumber,
  recordSet,
  reorderSessionExercise,
  sessionExercises,
  SessionExercise,
  setExerciseSkipped,
  substituteExercise,
  trainingVolume,
  WorkoutSession,
} from '../../domain/workout';
import { saveSession } from '../../desktop/workoutStore';

interface SetDraft {
  reps: string;
  durationSeconds: string;
  weightKg: string;
  rpe: string;
  rir: string;
  painScore: string;
  setType: 'normal' | 'warm_up' | 'drop_set';
}

const emptyDraft = (reps?: number, durationSeconds?: number): SetDraft => ({
  reps: reps?.toString() ?? '',
  durationSeconds: durationSeconds?.toString() ?? '',
  weightKg: '',
  rpe: '',
  rir: '',
  painScore: '',
  setType: 'normal',
});

export default function WorkoutSessionView({
  initial,
  library,
  onFinish,
  onSaved,
  assistantOpen,
  onToggleAssistant,
  onBack,
}: {
  initial: WorkoutSession;
  library: Exercise[];
  onSaved?: (session: WorkoutSession) => void;
  assistantOpen?: boolean;
  onToggleAssistant?: () => void;
  onFinish: (session: WorkoutSession) => void;
  onBack: () => void;
}) {
  const [session, setSession] = useState(initial);
  const [rest, setRest] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<{ exerciseId: string; setNumber: number }>();
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, SetDraft>>(() =>
    Object.fromEntries(
      sessionExercises(initial).map(({ exercise }) => [
        exercise.exerciseId,
        emptyDraft(exercise.reps, exercise.durationSeconds),
      ]),
    ),
  );

  useEffect(() => {
    if (rest <= 0) return;
    const id = setInterval(() => setRest((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(id);
  }, [rest]);

  const name = (id: string) => library.find((exercise) => exercise.id === id)?.name ?? id;
  const updateDraft = <K extends keyof SetDraft>(
    exerciseId: string,
    field: K,
    value: SetDraft[K],
  ) => {
    setDrafts((current) => ({
      ...current,
      [exerciseId]: { ...current[exerciseId], [field]: value },
    }));
  };

  async function persist(next: WorkoutSession) {
    await saveSession(next);
    setSession(next);
    onSaved?.(next);
    setError('');
  }

  async function done(slot: SessionExercise) {
    if (saving) return;
    setSaving(true);
    const target = slot.exercise;
    const exerciseId = target.exerciseId;
    const draft = drafts[exerciseId];
    const edit = editing?.exerciseId === exerciseId ? editing : undefined;
    const setNumber = edit?.setNumber ?? nextSetNumber(session, exerciseId);
    const existing = session.sets.find(
      (set) => set.exerciseId === exerciseId && set.setNumber === setNumber,
    );
    try {
      const next = recordSet(session, {
        exerciseId,
        setNumber,
        reps: target.reps === undefined ? undefined : Number(draft.reps),
        durationSeconds:
          target.durationSeconds === undefined ? undefined : Number(draft.durationSeconds),
        weightKg: draft.weightKg?decimal(draft.weightKg):0,
        rpe: draft.rpe ? decimal(draft.rpe) : undefined,
        rir: draft.rir ? decimal(draft.rir) : undefined,
        painScore: draft.painScore ? Number(draft.painScore) : undefined,
        completedAt: existing?.completedAt ?? new Date().toISOString(),
        setType: draft.setType,
      });
      await persist(next);
      setEditing(undefined);
      if (!existing && draft.setType !== 'drop_set') setRest(target.restSeconds);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function changeSession(change: () => WorkoutSession) {
    if (saving) return;
    setSaving(true);
    try {
      await persist(change());
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function replace(slot: SessionExercise) {
    const replacement = library.find((item) => item.id === replacements[slot.slotId]);
    if (!replacement) {
      setError('Hãy chọn bài thay thế');
      return;
    }
    try {
      const next = substituteExercise(session, slot.slotId, replacement);
      await persist(next);
      setDrafts((current) => ({
        ...current,
        [replacement.id]: emptyDraft(slot.exercise.reps, slot.exercise.durationSeconds),
      }));
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  function editSet(set: CompletedSet) {
    setDrafts((current) => ({
      ...current,
      [set.exerciseId]: {
        reps: set.reps?.toString() ?? '',
        durationSeconds: set.durationSeconds?.toString() ?? '',
        weightKg: set.weightKg.toString(),
        rpe: set.rpe?.toString() ?? '',
        rir: set.rir?.toString() ?? '',
        painScore: set.painScore?.toString() ?? '',
        setType: set.setType ?? 'normal',
      },
    }));
    setEditing({ exerciseId: set.exerciseId, setNumber: set.setNumber });
    setError('');
  }

  async function finish() {
    try {
      const next = completeSession(session);
      await saveSession(next);
      setSession(next);
      setError('');
      onFinish(next);
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  const exercises = sessionExercises(session);
  const visibleExercises = session.focusedExerciseId
    ? exercises.filter((item) => item.slotId === session.focusedExerciseId)
    : exercises;
  const effectiveIds = new Set(exercises.map((item) => item.exercise.exerciseId));

  return (
    <main className="session-page">
      <header>
        <button className="secondary button-with-icon" disabled={saving} onClick={onBack}>
          <MaterialIcon name="arrow_back" />
          Quay lại
        </button>
        <div>
          <p className="eyebrow">ĐANG TẬP</p>
          <h1>{session.title}</h1>
        </div>
        <button className="primary" disabled={saving} onClick={finish}>
          Kết thúc buổi
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {rest > 0 && (
        <div className="rest-banner">
          Nghỉ còn <strong>{rest}s</strong>
          <button onClick={() => setRest(0)}>Bỏ qua</button>
        </div>
      )}
      {session.focusedExerciseId && (
        <div className="rest-banner">
          Chế độ tập trung đang bật
          <button onClick={() => changeSession(() => focusExercise(session))}>
            Hiện tất cả bài
          </button>
        </div>
      )}
      <div className="session-list">
        {visibleExercises.map((slot) => {
          const item = slot.exercise;
          const draft = drafts[item.exerciseId];
          const next = nextSetNumber(session, item.exerciseId);
          const editingThis = editing?.exerciseId === item.exerciseId ? editing : undefined;
          const index = exercises.findIndex((entry) => entry.slotId === slot.slotId);
          const candidates = library.filter(
            (exercise) =>
              !exercise.archivedAt &&
              exercise.measureType === (item.reps === undefined ? 'duration' : 'reps') &&
              !effectiveIds.has(exercise.id),
          );
          return (
            <article className="session-exercise" key={slot.slotId}>
              <div>
                <h2>{name(item.exerciseId)}</h2>
                <p>
                  {item.sets} hiệp mục tiêu ·{' '}
                  {item.reps ? `${item.reps} lần` : `${item.durationSeconds} giây`} · nghỉ{' '}
                  {item.restSeconds}s
                </p>
                {item.setTargets?.length ? (
                  <p>
                    {item.setTargets
                      .map(
                        (target) =>
                          `#${target.setNumber}: ${target.reps ?? `${target.durationSeconds}s`} · ${target.setType}`,
                      )
                      .join(' | ')}
                  </p>
                ) : null}
                {item.exerciseId !== slot.slotId && <p>Thay cho {name(slot.slotId)}</p>}
              </div>
              <div className="session-actions">
                <button
                  className="secondary"
                  disabled={saving || index === 0}
                  onClick={() =>
                    changeSession(() => reorderSessionExercise(session, slot.slotId, index - 1))
                  }
                  aria-label="Lên"
                  title="Đưa bài lên"
                >
                  <MaterialIcon name="arrow_upward" />
                </button>
                <button
                  className="secondary"
                  disabled={saving || index === exercises.length - 1}
                  onClick={() =>
                    changeSession(() => reorderSessionExercise(session, slot.slotId, index + 1))
                  }
                  aria-label="Xuống"
                  title="Đưa bài xuống"
                >
                  <MaterialIcon name="arrow_downward" />
                </button>
                <button
                  className="secondary"
                  disabled={saving}
                  onClick={() => changeSession(() => focusExercise(session, slot.slotId))}
                >
                  Tập trung
                </button>
                <button
                  className="secondary"
                  disabled={saving}
                  onClick={() =>
                    changeSession(() => setExerciseSkipped(session, slot.slotId, !slot.skipped))
                  }
                >
                  {slot.skipped ? 'Tập lại bài' : 'Bỏ qua bài'}
                </button>
              </div>
              {slot.skipped && <p role="status">Đã bỏ qua bài này</p>}
              {!slot.skipped && (
                <ValidatedForm
                  className="set-controls log-set"
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    void done(slot);
                  }}
                >
                  {item.reps !== undefined ? (
                    <label>
                      Số lần thực tế
                      <input
                        type="number" required min="1" max="10000" step="1" value={draft.reps}
                        onChange={(event) =>
                          updateDraft(item.exerciseId, 'reps', event.target.value)
                        }
                      />
                    </label>
                  ) : (
                    <label>
                      Thời lượng thực tế (giây)
                      <input
                        type="number" required min="1" max="86400" step="1" value={draft.durationSeconds}
                        onChange={(event) =>
                          updateDraft(item.exerciseId, 'durationSeconds', event.target.value)
                        }
                      />
                    </label>
                  )}
                  <label>
                    Tạ (kg)
                    <input
                      type="text" inputMode="decimal" data-decimals="1" data-half="true"
                      min="0"
                      step="0.5"
                      placeholder="0 nếu không dùng tạ"
                      value={draft.weightKg}
                      onChange={(event) =>
                        updateDraft(item.exerciseId, 'weightKg', event.target.value)
                      }
                    />
                  </label>
                  <details
                    className="more-options effort"
                    key={editingThis?.setNumber ?? 0}
                    open={!!editingThis}
                  >
                    <summary>
                      Độ khó, mức đau và kiểu hiệp
                      {draft.rpe || draft.rir || draft.painScore || draft.setType !== 'normal'
                        ? ' · Đã nhập'
                        : ''}
                    </summary>
                    <div className="effort-grid">
                      <label>
                        RPE
                        <input
                          type="text" inputMode="decimal" data-decimals="1" data-half="true"
                          min="1"
                          max="10"
                          step="0.5"
                          value={draft.rpe}
                          onChange={(event) =>
                            updateDraft(item.exerciseId, 'rpe', event.target.value)
                          }
                        />
                      </label>
                      <label>
                        RIR
                        <input
                          type="text" inputMode="decimal" data-decimals="1" data-half="true"
                          min="0"
                          max="10"
                          step="0.5"
                          value={draft.rir}
                          onChange={(event) =>
                            updateDraft(item.exerciseId, 'rir', event.target.value)
                          }
                        />
                      </label>
                      <label>
                        Mức đau
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="1"
                          value={draft.painScore}
                          onChange={(event) =>
                            updateDraft(item.exerciseId, 'painScore', event.target.value)
                          }
                        />
                      </label>
                      <label>
                        Kiểu hiệp
                        <select
                          value={draft.setType}
                          onChange={(event) =>
                            updateDraft(
                              item.exerciseId,
                              'setType',
                              event.target.value as SetDraft['setType'],
                            )
                          }
                        >
                          <option value="normal">Bình thường</option>
                          <option value="warm_up">Khởi động</option>
                          <option value="drop_set">Drop-set</option>
                        </select>
                      </label>
                    </div>
                  </details>
                  <button
                    className="primary"
                    disabled={saving || (!editingThis && next > item.sets)}
                  >
                    {editingThis
                      ? `Lưu chỉnh sửa hiệp ${editingThis.setNumber}`
                      : `Hoàn thành hiệp ${Math.min(next, item.sets)}`}
                  </button>
                </ValidatedForm>
              )}
              {!slot.skipped &&
                item.exerciseId === slot.slotId &&
                session.sets.every((set) => set.exerciseId !== item.exerciseId) && (
                  <details className="more-options swap">
                    <summary>Đổi bài tập</summary>
                    <div className="set-controls">
                      <label>
                        Thay bằng
                        <select
                          value={replacements[slot.slotId] ?? ''}
                          onChange={(event) =>
                            setReplacements((current) => ({
                              ...current,
                              [slot.slotId]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Chọn bài</option>
                          {candidates.map((exercise) => (
                            <option key={exercise.id} value={exercise.id}>
                              {exercise.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button className="secondary" onClick={() => replace(slot)}>
                        Thay bài
                      </button>
                    </div>
                  </details>
                )}
              {session.sets.filter((set) => set.exerciseId === item.exerciseId).length > 0 && (
                <ol>
                  {session.sets
                    .filter((set) => set.exerciseId === item.exerciseId)
                    .map((set) => (
                      <li key={set.setNumber}>
                        Hiệp {set.setNumber}:{' '}
                        {set.reps !== undefined ? `${set.reps} lần` : `${set.durationSeconds} giây`}{' '}
                        · {set.weightKg} kg
                        {set.rpe !== undefined ? ` · RPE ${set.rpe}` : ''}
                        {set.rir !== undefined ? ` · RIR ${set.rir}` : ''}
                        {set.painScore !== undefined ? ` · đau ${set.painScore}` : ''}
                        {set.setType && set.setType !== 'normal' ? ` · ${set.setType}` : ''}{' '}
                        <button
                          className="secondary"
                          onClick={() => editSet(set)}
                          aria-label={`Sửa hiệp ${set.setNumber} ${name(set.exerciseId)}`}
                        >
                          Sửa
                        </button>
                      </li>
                    ))}
                </ol>
              )}
            </article>
          );
        })}
      </div>
      <footer className="session-summary">
        <span>
          Đã ghi {session.sets.length} hiệp · Volume {trainingVolume(session).toFixed(1)} kg
        </span>
        {onToggleAssistant && (
          <button
            type="button"
            className="session-chat"
            aria-expanded={assistantOpen}
            onClick={onToggleAssistant}
          >
            <MaterialIcon name="auto_awesome" />
            Trợ lý AI
          </button>
        )}
      </footer>
    </main>
  );
}
