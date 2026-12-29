import { useState } from 'react';
import type { ScheduleState } from '../../domain/schedule';
import MuscleMap from './MuscleMap';

export default function MuscleBrowser({
  state,
  onOpen,
}: {
  state: ScheduleState;
  onOpen: (group: string) => void;
}) {
  const [selected, select] = useState('');
  const items = state.library.filter((item) => !item.archivedAt);
  const groups = [...new Set(items.map((item) => item.muscleGroup))].sort();
  const filtered = items.filter((item) => !selected || item.muscleGroup === selected);
  return (
    <div className="muscle-browser">
      <section className="panel">
        <h2>Bản đồ cơ</h2>
        <p className="muted">
          {items.length
            ? 'Chạm vào điểm xanh để xem bài tập.'
            : 'Thêm bài tập vào kho để kích hoạt các nhóm cơ.'}
        </p>
        <MuscleMap groups={groups} selected={selected} onSelect={select} />
      </section>
      <section className="panel muscle-results">
        <h2 aria-live="polite">
          {selected || 'Tất cả nhóm cơ'} · {filtered.length} bài
        </h2>
        <button type="button" className="primary" onClick={() => onOpen(selected)}>
          {items.length ? 'Xem trong kho' : 'Mở kho bài tập'}
        </button>
        <ul>
          {filtered.map((item) => (
            <li key={item.id}>
              <strong>{item.name}</strong>
              <span>
                {item.muscleGroup} · {item.equipment}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
