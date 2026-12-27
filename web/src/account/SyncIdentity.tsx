export default function SyncIdentity() {
  return (
    <aside className="sync-brand">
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
      <svg className="sync-tracks" viewBox="0 0 400 310" aria-hidden="true">
        <defs>
          <linearGradient id="track" x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#60ffcd" />
            <stop offset=".5" stopColor="#04cc91" />
            <stop offset="1" stopColor="#036846" />
          </linearGradient>
        </defs>
        <g transform="rotate(-36 200 155)" fill="none" stroke="url(#track)">
          {Array.from({ length: 14 }, (_, i) => (
            <rect
              key={i}
              x={5 + 8 * i}
              y={29 + 8 * i}
              width={390 - 16 * i}
              height={252 - 16 * i}
              rx={126 - 8 * i}
              strokeWidth={i === 4 ? 5 : 1.5}
              opacity={i === 4 ? 1 : 0.32 + i * 0.032}
            />
          ))}
          <circle cx="269" cy="61" r="8" fill="#e1fff0" strokeWidth="3" />
          <circle cx="269" cy="61" r="17" strokeWidth="2" />
        </g>
        <path
          d="M148 158h28l12-23 16 43 11-20h33"
          fill="none"
          stroke="#bcffe3"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="sync-claim">
        <strong>Tập ở bất cứ đâu.</strong>
        <p>
          Ghi lại buổi tập ngay cả khi mất mạng. Đồng bộ với các thiết bị khác khi bạn kết nối lại.
        </p>
      </div>
    </aside>
  );
}
