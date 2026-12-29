import { useState } from 'react';
import { scopeNames, sections, type Scope } from './coachContext';
import MaterialIcon from '../../components/MaterialIcon';

export default function CoachAccess({
  scopes,
  onChange,
  busy,
  provider,
  weeklySetup,
  onWeek,
  onSetupDone,
}: {
  scopes: Scope[];
  onChange: (next: Scope[]) => void;
  busy: boolean;
  provider: string;
  weeklySetup: boolean;
  onWeek?: () => void;
  onSetupDone: () => void;
}) {
  const [manual, setManual] = useState(false);
  const expanded = weeklySetup || manual;
  const setExpanded = (open: boolean) => {
    setManual(open);
    if (!open) onSetupDone();
  };
  return (
    <div className="coach-access">
      <button
        className="access-toggle"
        type="button"
        aria-expanded={expanded}
        disabled={busy}
        onClick={() => setExpanded(!expanded)}
      >
        <MaterialIcon name="fact_check" />
        <span>
          {scopes.length ? 'Đọc và chỉnh sửa · ' + scopes.length + '/4' : 'Dữ liệu · Chỉ chat'}
        </span>
        <MaterialIcon name="chevron_right" />
      </button>
      {onWeek && !expanded && (
        <button
          type="button"
          className="week-shortcut"
          aria-label="Lên lịch cả tuần"
          onClick={onWeek}
          disabled={busy}
        >
          <MaterialIcon name="calendar_month" /> Lịch tuần
        </button>
      )}
      {expanded && (
        <div className="access-body">
          {weeklySetup && <strong>Dữ liệu cho lịch cả tuần</strong>}
          <p>
            Khi gửi, <strong>{provider}</strong> nhận câu hỏi và tóm tắt các nhóm đã bật. Bạn duyệt
            toàn bộ đề xuất một lần.
          </p>
          {scopeNames.map((scope) => (
            <label key={scope}>
              <input
                type="checkbox"
                aria-label={sections[scope][0]}
                checked={scopes.includes(scope)}
                disabled={busy}
                onChange={(e) =>
                  onChange(
                    e.target.checked ? [...scopes, scope] : scopes.filter((s) => s !== scope),
                  )
                }
              />
              <span>
                <strong>{sections[scope][0]}</strong>
                <small>{sections[scope][1]}</small>
              </span>
            </label>
          ))}
          <div>
            <button
              type="button"
              disabled={busy}
              className="secondary"
              onClick={() => onChange(scopes.length === 4 ? [] : scopeNames)}
            >
              {scopes.length === 4 ? 'Tắt tất cả' : 'Chọn cả 4'}
            </button>
            <button type="button" className="primary" onClick={() => setExpanded(false)}>
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
