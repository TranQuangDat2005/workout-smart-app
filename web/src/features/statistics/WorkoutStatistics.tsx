import { useMemo } from 'react';
import { loadProfileHistory } from '../../desktop/profile';
import { loadNutrition } from '../../desktop/nutritionStore';
import { loadSessions } from '../../desktop/workoutStore';
import { summarize, weightHistory } from '../../domain/statistics';
import StatisticsRange from './StatisticsRange';
import { useStatsRange } from './range';

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const kilograms = (value: number) => `${number.format(value)} kg`;
const day = (iso: string) => iso.slice(0, 10);

interface Props { exerciseName: (id: string) => string; now?: Date }

// Workout statistics for Feature 027. The nutrition history keeps its own page.
export default function WorkoutStatistics({ exerciseName, now = new Date() }: Props) {
  const range = useStatsRange(now);
  const { from, to, validRange } = range;
  const summary = useMemo(() => {
    if (!validRange) return undefined;
    const nutrition = loadNutrition();
    const metrics = weightHistory(nutrition.metrics, loadProfileHistory());
    return summarize(loadSessions(), { ...nutrition, metrics }, { from, to }, now);
  }, [from, to, validRange, now]);
  const change = summary?.weightChange;
  const changeText = !change ? 'không đổi' : `${change > 0 ? 'tăng' : 'giảm'} ${kilograms(Math.abs(change))}`;

  return <div className="stats-page">
    <StatisticsRange range={range} />
    {!summary ? (!range.complete
      ? <p>Chọn ngày bắt đầu và ngày kết thúc.</p>
      : <p role="alert">Ngày bắt đầu phải trước hoặc cùng ngày kết thúc.</p>) : <>
      <section className="stats-grid" aria-label="Tổng quan tập luyện trong khoảng đã chọn">
        <article><strong>{summary.sessions}</strong><span>Buổi đã hoàn thành</span></article>
        <article><strong>{summary.sets}</strong><span>Hiệp đã tập</span></article>
        <article><strong>{kilograms(summary.volume)}</strong><span>Tổng khối lượng</span></article>
        <article><strong>{summary.currentStreakWeeks}</strong><span>Chuỗi hiện tại (tuần)</span></article>
        <article><strong>{summary.streakWeeks}</strong><span>Chuỗi dài nhất (tuần)</span></article>
      </section>
      <section className="panel" aria-labelledby="workout-adherence-title">
        <h2 id="workout-adherence-title">Tỷ lệ hoàn thành</h2>
        <p>{summary.completionAdherence === undefined
          ? 'Chưa có buổi tập nào bắt đầu trong khoảng này.'
          : `${number.format(summary.completionAdherence)}% · ${summary.sessions} trên ${summary.startedSessions} buổi đã bắt đầu`}</p>
        <p>Một tuần đạt chuẩn có ít nhất ba buổi hoàn tất, tính từ Thứ hai đến Chủ nhật. Chuỗi được tính trên toàn bộ lịch sử; khi tuần này chưa đủ ba buổi, chuỗi hiện tại vẫn nối từ tuần trước.</p>
      </section>
      <section className="panel" aria-labelledby="workout-weight-title">
        <h2 id="workout-weight-title">Cân nặng</h2>
        {summary.weightStart === undefined || summary.weightEnd === undefined
          ? <p className="empty">Chưa có cân nặng nào được ghi trong khoảng này.</p>
          : <ol aria-label="Cân nặng trong khoảng" role="list">
            <li><span>Cân nặng đầu kỳ</span><strong>{kilograms(summary.weightStart)}</strong></li>
            <li><span>Cân nặng cuối kỳ</span><strong>{kilograms(summary.weightEnd)}</strong></li>
            <li><span>Chênh lệch</span><strong>{changeText}</strong></li>
          </ol>}
      </section>
      <section className="panel" aria-labelledby="workout-records-title">
        <h2 id="workout-records-title">Kỷ lục cá nhân</h2>
        {summary.personalRecords.length === 0 ? <p className="empty">Chưa có hiệp tập với tạ nào trong khoảng này.</p>
          : <table className="data-table">
            <caption className="visually-hidden">Kỷ lục theo bài tập trong khoảng đã chọn</caption>
            <thead><tr><th scope="col">Bài tập</th><th scope="col">Tạ nặng nhất</th><th scope="col">Ước lượng 1RM cao nhất</th></tr></thead>
            <tbody>{summary.personalRecords.map((record) => <tr key={record.exerciseId}>
              <th scope="row">{exerciseName(record.exerciseId)}</th>
              <td>{kilograms(record.weight.weightKg)} × {record.weight.reps} lần<br/><time dateTime={record.weight.completedAt}>{day(record.weight.completedAt)}</time></td>
              <td>{kilograms(record.estimatedOneRepMax.valueKg)}<br/><small>từ {kilograms(record.estimatedOneRepMax.weightKg)} × {record.estimatedOneRepMax.reps} lần</small></td>
            </tr>)}</tbody>
          </table>}
      </section>
    </>}
  </div>;
}
