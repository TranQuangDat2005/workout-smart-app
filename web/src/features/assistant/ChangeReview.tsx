import { useState } from 'react';
import type { CoachEdit } from './coachEdit';
import MaterialIcon from '../../components/MaterialIcon';

export default function ChangeReview({ edit }: { edit: CoachEdit }) {
  const [compare, setCompare] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const weekly = edit.rows?.some((row) => row.weekday !== undefined);
  if (!edit.rows)
    return (
      <dl>
        <dt>Hiện tại</dt>
        <dd>{edit.before}</dd>
        <dt>Đề xuất</dt>
        <dd>{edit.after}</dd>
      </dl>
    );
  return (
    <>
      <p className="review-count">{edit.after}</p>
      {weekly && (
        <>
          <p className="review-note">
            Thay lịch tuần mặc định, kể cả mục tiêu từng hiệp. Giữ nguyên ngoại lệ, chiến dịch và
            buổi đã bắt đầu.
          </p>
          <div className="week-tools">
            <button
              className="compare-week"
              type="button"
              aria-pressed={compare}
              onClick={() => setCompare(!compare)}
            >
              {compare ? 'Ẩn lịch hiện tại' : 'So với lịch hiện tại'}
            </button>
            <button
              type="button"
              className="compare-week"
              aria-pressed={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Thu gọn' : 'Chi tiết cả tuần'}
            </button>
          </div>
        </>
      )}
      <ol className="review-rows">
        {edit.rows.map((row, index) => (
          <li key={index}>
            {row.weekday !== undefined ? (
              <details key={String(expanded)} open={expanded}>
                <summary>
                  <span>{row.title}</span>
                  <small>{row.exercises?.length ? row.exercises.length + ' bài' : 'Nghỉ'}</small>
                  <MaterialIcon name="chevron_right" />
                </summary>
                <p>{row.after}</p>
              </details>
            ) : (
              <>
                <strong>{row.title}</strong>
                <small>Hiện tại · {row.before}</small>
                <p>{row.after}</p>
              </>
            )}
            {compare && row.weekday !== undefined && <small>Hiện tại · {row.before}</small>}
          </li>
        ))}
      </ol>
    </>
  );
}
