import { RangePreset, StatsRangeState } from './range';

export default function StatisticsRange({ range }: { range: StatsRangeState }) {
  return <header className="stats-toolbar">
    <label className="field">Khoảng thời gian<select aria-label="Khoảng thống kê" value={range.preset} onChange={(event) => range.setPreset(event.target.value as RangePreset)}>
      <option value="all">Toàn bộ</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="90">90 ngày</option><option value="custom">Tùy chỉnh</option>
    </select></label>
    {range.preset === 'custom' && <div className="inline-form">
      <label className="field">Từ ngày<input aria-label="Từ ngày thống kê" type="date" value={range.customFrom} onChange={(event) => range.setCustomFrom(event.target.value)} /></label>
      <label className="field">Đến ngày<input aria-label="Đến ngày thống kê" type="date" value={range.customTo} onChange={(event) => range.setCustomTo(event.target.value)} /></label>
    </div>}
  </header>;
}
