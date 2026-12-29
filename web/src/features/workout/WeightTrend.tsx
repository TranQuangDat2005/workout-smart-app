import { useId } from 'react';
import type { WorkoutSession } from '../../domain/workout';

export function WeightTrend({ sessions, id }: { sessions: WorkoutSession[]; id: string }) {
  const gradient = 'trend' + useId().replace(/:/g, '');
  const values = sessions
    .flatMap((s) => {
      const weights = s.sets.filter((set) => set.exerciseId === id).map((set) => set.weightKg);
      return weights.length ? [Math.max(...weights)] : [];
    })
    .slice(-8);
  const high = Math.max(0, ...values);
  const low = Math.min(...values);
  const points = values.map((weight, i) => [
    4 + (132 * i) / Math.max(1, values.length - 1),
    high === low ? 23 : 42 - ((weight - low) * 36) / (high - low),
  ]);
  const path = points.map((p) => p.join(',')).join(' ');
  return (
    <div className="weight-trend">
      <span>
        {values.length ? 'Tạ cao nhất · ' + values.length + ' buổi' : 'Nhật ký mức tạ'}
        <strong>{values.length ? high + ' kg' : 'Chưa có buổi trước'}</strong>
      </span>
      {values.length > 1 && (
        <svg
          role="img"
          aria-label={'Tạ tối đa từng buổi (kg) ' + values.join(', ')}
          viewBox="0 0 140 52"
        >
          <defs>
            <linearGradient id={gradient} x2="0" y2="1">
              <stop stopColor="#00d992" stopOpacity=".42" />
              <stop offset="1" stopColor="#00d992" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={'4,52 ' + path + ' 136,52'} fill={'url(#' + gradient + ')'} />
          <polyline points={path} fill="none" stroke="#00d992" strokeWidth="2" />
          {points.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3" fill="#a1ffde" />
          ))}
        </svg>
      )}
    </div>
  );
}
