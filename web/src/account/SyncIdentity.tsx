import PaceArt from '../components/PaceArt';
export function Wordmark() {
  return (
    <div className="sync-wordmark">
      <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="13" fill="currentColor" />
        <path
          d="M8 13l4 15 8-14 4 14 8-15"
          stroke="#071913"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      WorkoutSmart
    </div>
  );
}

export default function SyncIdentity() {
  return (
    <aside className="sync-brand">
      <Wordmark />
      <PaceArt />
      <div className="sync-claim">
        <strong>Tập ở bất cứ đâu.</strong>
        <p>Đăng nhập để xem lịch tập, dinh dưỡng và tiến độ trên mọi thiết bị.</p>
      </div>
    </aside>
  );
}
