import ValidatedForm from '../../components/ValidatedForm';
import MaterialIcon from '../../components/MaterialIcon';
import { useEffect, useState } from 'react';
import { Exercise, PlannedExercise } from '../../domain/schedule';

export default function PlannedExerciseEditor({
  item,
  exercise,
  index,
  onSave,
  onMove,
  onRemove,
}: {
  item: PlannedExercise;
  exercise: Exercise;
  index: number;
  onSave: (value: {
    sets: number;
    reps?: number;
    durationSeconds?: number;
    restSeconds: number;
  }) => void;
  onRemove?: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  const [sets, setSets] = useState(String(item.sets));
  const [target, setTarget] = useState(String(item.reps ?? item.durationSeconds ?? 1));
  const [rest, setRest] = useState(String(item.restSeconds));
  useEffect(() => {
    setSets(String(item.sets));
    setTarget(String(item.reps ?? item.durationSeconds ?? 1));
    setRest(String(item.restSeconds));
  }, [item]);

  const repetitions = exercise.measureType === 'reps';
  return (
    <div role="listitem" className="plan-row">
      <details className="plan-editor">
        <summary>
          <span>
            <strong>{exercise.name}</strong>
            <small>
              {item.sets} hiệp × {repetitions ? item.reps + ' lần' : item.durationSeconds + ' giây'}{' '}
              · Nghỉ {item.restSeconds}s
            </small>
          </span>
          <MaterialIcon name="edit" />
        </summary>
        <ValidatedForm
          onSubmit={(event) => {
            event.preventDefault();
            onSave({
              sets:Number(sets),
              restSeconds:Number(rest),
              ...(repetitions ? { reps: Number(target) } : { durationSeconds: Number(target) }),
            });
          }}
        >
          <label>
            Hiệp
            <input
              required
              aria-label={'Hiệp ' + exercise.name}
              type="number"
              min={1}
              max={100}
              value={sets}
              onChange={(event) => setSets(event.target.value)}
            />
          </label>
          <label>
            {repetitions ? 'Số lần' : 'Giây'}
            <input
              required
              aria-label={'Target ' + exercise.name}
              type="number"
              min={1}
              max={repetitions?10000:86400} value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          </label>
          <label>
            Nghỉ (giây)
            <input
              required
              aria-label={'Nghỉ ' + exercise.name}
              type="number"
              min={0}
              max={3600}
              value={rest}
              onChange={(event) => setRest(event.target.value)}
            />
          </label>
          <div className="campaign-actions">
            <button className="primary" aria-label={'Lưu target ' + exercise.name}>
              Lưu
            </button>
            <button
              type="button"
              className="secondary"
              aria-label={'Đưa ' + exercise.name + ' lên'}
              disabled={index === 0}
              onClick={() => onMove(-1)}
            >
              <MaterialIcon name="arrow_upward" />
            </button>
            <button
              type="button"
              className="secondary"
              aria-label={'Đưa ' + exercise.name + ' xuống'}
              onClick={() => onMove(1)}
            >
              <MaterialIcon name="arrow_downward" />
            </button>
            {onRemove && (
              <button
                type="button"
                className="secondary remove-exercise"
                aria-label={'Gỡ ' + exercise.name + ' khỏi ngày này'}
                onClick={() => {
                  if (
                    window.confirm(
                      'Gỡ “' +
                        exercise.name +
                        '” khỏi ngày này trong lịch tuần? Bài vẫn còn trong kho.',
                    )
                  )
                    onRemove();
                }}
              >
                <MaterialIcon name="delete" /> Gỡ khỏi ngày này
              </button>
            )}
          </div>
        </ValidatedForm>
      </details>
    </div>
  );
}
