import { useId } from 'react';

// Group names come from the user's library. Preserve exact labels in the filter.
const zones = [
  ['Vai', /vai|shoulder|delt/, 33, 22],
  ['Ngực', /nguc|chest|pectoral/, 57, 27],
  ['Lưng', /lung|back|latissimus|lats/, 42, 36],
  ['Tay', /tay|bicep|tricep|arm/, 69, 35],
  ['Bụng', /bung|core|abs|abdominal/, 47, 43],
  ['Mông', /mong|glute|hip/, 59, 53],
  ['Đùi', /dui|chan|quad|leg|hamstring/, 42, 65],
  ['Bắp chân', /bap chan|calf|calves/, 60, 80],
] as const;

export default function MuscleMap({
  groups,
  selected,
  onSelect,
}: {
  groups: string[];
  selected: string;
  onSelect: (name: string) => void;
}) {
  const id = useId().replace(/:/g, '');
  const options = zones.map(() => [] as string[]);
  const other: string[] = [];
  groups.forEach((group) => {
    const text = group
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/đ/g, 'd');
    const index = text.includes('bap chan')
      ? 7
      : zones.findIndex(([, pattern]) => pattern.test(text));
    (options[index] ?? other).push(group);
  });
  return (
    <div className="body-picker">
      <div className="muscles">
        <svg aria-hidden="true" viewBox="0 0 200 360" fill="none">
          <defs>
            <linearGradient id={id + 'shade'} x2="1" y2=".5">
              <stop stopColor="#40514e" />
              <stop offset=".5" stopColor="#90a4a2" />
              <stop offset="1" stopColor="#354440" />
            </linearGradient>
          </defs>
          <g stroke="#508370" fill="none" opacity=".24">
            <ellipse cx="100" cy="183" rx="133" ry="133" strokeDasharray="2 5" />
            <ellipse cx="100" cy="183" rx="105" ry="105" />
          </g>
          <ellipse fill="#0006" cx="100" cy="348" rx="64" ry="7" />
          <path
            fill={'url(#' + id + 'shade)'}
            d="M82 27Q81 6 100 6T118 27L116 35L113 44L105 51H95L87 44L84 35Z"
          />
          {[false, true].map((flip) => (
            <g
              key={String(flip)}
              transform={flip ? 'translate(200 0) scale(-1 1)' : undefined}
              fill={'url(#' + id + 'shade)'}
              stroke="#182622"
              strokeWidth="1.4"
              strokeLinejoin="round"
            >
              <path d="M90 46L87 57Q82 61 56 68Q40 72 41 97L30 131Q22 138 13 169L9 185L13 196L22 184L25 173Q42 152 47 139L59 109L69 142L66 173L54 210L59 251Q48 278 62 303L64 326L51 342L52 347L77 344L76 320Q85 281 79 254L91 225L100 190V70Z" />
              <path d="M89 50L99 70L66 65L86 57ZM62 68Q42 66 41 101L54 95L68 73Z" />
              <path d="M59 98Q60 74 73 72L99 76V101Q79 114 59 98ZM55 99L43 104L33 135Q54 130 55 99Z" />
              <path d="M32 136L46 133L22 172L14 173L20 149ZM62 105L80 112L79 151L70 141Z" />
              {[0, 1, 2].map((n) => (
                <path
                  key={n}
                  transform={'translate(0 ' + n * 16 + ')'}
                  d="M82 111Q89 107 99 108V122L82 124Z"
                />
              ))}
              <path d="M68 145L81 156L99 157V177L77 164ZM66 166L99 182V198L86 227L57 219Z" />
              <path fill="#21342f" d="M66 165L99 175V202L90 226L54 219Z" />
              <path d="M58 221L85 227L77 250L61 249ZM60 259Q51 282 66 310L75 268L71 257ZM65 322L76 324L77 344L52 347L51 342Z" />
            </g>
          ))}
        </svg>
        {zones.map(([label, , x, y], i) => {
          const names = options[i];
          const current = names.includes(selected);
          return (
            <button
              key={label}
              type="button"
              className={x < 50 ? 'left' : 'right'}
              style={{
                top: y + '%',
                [x < 50 ? 'left' : 'right']: 0,
                width: (x < 50 ? x : 100 - x) + '%',
              }}
              disabled={!names.length}
              aria-pressed={current}
              onClick={() => onSelect(current ? '' : names[0])}
            >
              <span>{label}</span>
              <i />
            </button>
          );
        })}
      </div>
      <div className="muscle-tags">
        <button type="button" aria-pressed={!selected} onClick={() => onSelect('')}>
          Tất cả
        </button>
        {[...options.flat(), ...other].map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={selected === name}
            onClick={() => onSelect(selected === name ? '' : name)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
