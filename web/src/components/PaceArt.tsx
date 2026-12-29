import { useId } from 'react';

/** Inline vector artwork keeps the sign-in screen and workout banner available offline. */
export default function PaceArt() {
  const id = 'pace' + useId().replace(/:/g, '');
  return (
    <svg
      className="pace-art"
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 480 350"
      fill="none"
    >
      <defs>
        <linearGradient id={id + 'sun'} x1=".2" x2=".5" y2="1">
          <stop stopColor="#bbffdc" />
          <stop offset=".55" stopColor="#2ce7ac" />
          <stop offset="1" stopColor="#00a879" />
        </linearGradient>
        <linearGradient id={id + 'vest'} x1=".2" x2=".9" y2="1">
          <stop stopColor="#daffb7" />
          <stop offset=".56" stopColor="#73efaa" />
          <stop offset="1" stopColor="#2dba96" />
        </linearGradient>
        <pattern id={id + 'grid'} width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#d5ffdf" opacity=".42" />
        </pattern>
      </defs>
      <circle cx="273" cy="173" r="137" fill={'url(#' + id + 'sun)'} />
      <circle cx="273" cy="173" r="148" stroke="#efffef" opacity=".24" strokeDasharray="2 6" />
      <path d="M119 86H25m76 9H66m343 144h48m-81 56h-64M37 184h112" stroke="#8af9bb" opacity=".7" />
      <path fill={'url(#' + id + 'grid)'} d="M34 113h130v112H34zm307 93h110v94H341z" />
      <g transform="rotate(-22 240 190)" stroke="#caffe3">
        {Array.from({ length: 7 }, (_, i) => (
          <ellipse
            key={i}
            cx="240"
            cy="190"
            rx={228 - i * 4}
            ry={65 - i * 4}
            opacity={0.12 + i * 0.047}
          />
        ))}
      </g>
      <g strokeLinecap="round" strokeLinejoin="round">
        <path d="M278 120q22 6 36 25l20-9 24-19 11 7-34 39q-10 10-21 6l-47-13z" fill="#192334" />
        <path d="m354 122 6-14 12-10 6-1-3 6 9-2-2 10-16 14z" fill="#27364c" />
        <path d="m334 136 9-7 7 10-8 9z" fill="#8cf1ad" />
        <path d="M208 185q-22-3-42 34l-19 22-81-9-3 13 88 27q12 4 23-4l67-52z" fill="#1c283e" />
        <path d="m169 244-17 15-70-20 60 6 12 5 12-16z" fill="#3e5670" />
        <path d="m83 234-2 15-15-4 3-13z" fill="#b8fdd6" />
        <path d="m67 229 6 9-7 10-2 24-6 5-8-7-4-39 5-7z" fill="#a9ffbe" />
        <path d="m51 227 3 36 6 10m3-40-1 11" stroke="#226857" strokeWidth="4" />
        <path
          d="m204 175 40 10q20-9 48-13 23-2 24 17-2 21-14 52l-13 43-12-1 2-74-51 17q-35 10-45-16z"
          fill="#101a2a"
        />
        <path d="m215 205 75-26 13 3-43 11-36 17z" fill="#3a5366" />
        <path d="m305 193-16 54-4 24 1-62z" fill="#2e4256" />
        <path d="m277 261 18 3-6 20-13-1z" fill="#e1ffe2" />
        <path d="m276 279 12 2 12 15 20 9q6 6-7 8l-47-13 1-11z" fill="#70ecaa" />
        <path d="m266 297 48 13 6-1m-37-17 8 1" stroke="#14534c" strokeWidth="4" />
        <path d="m271 103 19-23 20 13-11 25-12 10z" fill="#172637" />
        <path d="m288 86q-9-23 8-34 17-9 32 3l1 14-5 6 3 10-7 2-8 13-17-4z" fill="#233144" />
        <path d="m306 83 7-11 13-7-4 10 4 9-7 1-7 12-13-3z" fill="#39536a" />
        <path
          d="M289 87q-17-17-9-30l-4-5 13-2q5-13 22-9l7-3 14 10 4 11-11 5-16-4-2 9-9 2-3 11z"
          fill="#101a28"
        />
        <path d="m284 57 21-11 12 2" stroke="#496172" strokeWidth="3" />
        <path
          d="M195 180q17-14 28-40 10-30 46-39l10-1 20 16q-2 18-27 40l-22 30-19 1-19-7z"
          fill={'url(#' + id + 'vest)'}
        />
        <path d="m209 173 37-41 35-2-38 13-11 16 31-12-34 30z" fill="#106356" />
        <path d="m286 107-7 17-27 10-9-18 21-14z" fill="#162335" />
        <path
          d="M266 125q-6 6-30 3l-28-5-36 22-10-8 43-37q6-4 18-2l39 7q16 7 4 20z"
          fill="#25394e"
        />
        <path d="m262 107-46-7-11 2-25 24 31-15 30 3z" fill="#456379" />
        <path d="m171 145-12 9-16 3 8-7-12 2 10-8 14-8z" fill="#283d50" />
        <path d="m246 105 2 19m-6-20 2 20" stroke="#b7ffba" strokeWidth="3" />
        <path
          d="M24 293q97-7 153-32m168-36 97-47M76 308l82-21"
          stroke="#91f6bb"
          strokeWidth="2"
          opacity=".72"
        />
      </g>
    </svg>
  );
}
