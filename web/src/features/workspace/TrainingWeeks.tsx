import { localDate, resolveDay, type ScheduleState } from '../../domain/schedule';
import PaceArt from '../../components/PaceArt';

export default function TrainingWeeks({ state, today }: { state: ScheduleState; today: string }) {
  const start = new Date(today + 'T12:00:00');
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const weeks = Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: 7 }, (_, j) => {
      const date = new Date(start);
      date.setDate(date.getDate() + 7 * i + j);
      return resolveDay(state, localDate(date));
    }),
  );
  const short = (day: string) => day.slice(5).split('-').reverse().join('/');
  const active = resolveDay(state, today);
  const names = new Map(state.library.map((item) => [item.id, item.name]));
  return (
    <section className="training-weeks">
      <header>
        <PaceArt />
        <div>
          <p className="eyebrow">4 tuần tới</p>
          <h2>{active.campaignName || 'Kế hoạch tập'}</h2>
          <span>
            {short(weeks[0][0].date)} – {short(weeks[3][6].date)}
          </span>
        </div>
      </header>
      <p>Chạm từng tuần để xem bài theo ngày.</p>
      <div className="timeline">
        {weeks.map((week, i) => (
          <details key={week[0].date}>
            <summary>
              <strong>
                {i === 0 ? 'Tuần này' : 'Tuần ' + (i + 1)} · {short(week[0].date)} –{' '}
                {short(week[6].date)}
              </strong>
              <span>{week.filter((d) => d.exercises.length).length} buổi</span>
              <div>
                {week.map((day, j) => (
                  <b
                    key={day.date}
                    data-planned={!!day.exercises.length}
                    aria-current={day.date === today ? 'date' : undefined}
                  >
                    {j === 6 ? 'CN' : 'T' + (j + 2)}
                  </b>
                ))}
              </div>
            </summary>
            {week.map((day) => (
              <div className="timeline-day" key={day.date}>
                <strong>{short(day.date)}</strong>
                <span>
                  {day.exercises.length
                    ? day.exercises.map((ex) => names.get(ex.exerciseId) ?? 'Bài tập').join(' · ')
                    : 'Chưa có bài'}
                </span>
              </div>
            ))}
          </details>
        ))}
      </div>
    </section>
  );
}
