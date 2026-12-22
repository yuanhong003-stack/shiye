import { useId } from 'react';

type Motif = 'matrix' | 'layers' | 'tree' | 'curve' | 'timeline' | 'cards';

function pickMotif(title: string, index: number): Motif {
  const t = title || '';
  if (/代数|矩阵|线性|高数|数学|微积分|方程/.test(t)) return 'matrix';
  if (/概率|统计|分布|随机/.test(t)) return 'curve';
  if (/操作系统|组成|体系|编译|计算机|微机|原理/.test(t)) return 'layers';
  if (/网络|前端|Web|web|HTML|数据|算法|结构|程序|代码|软件/.test(t)) return 'tree';
  if (/史|政治|语文|英语|English|法律|法学|近代|现代/.test(t)) return 'timeline';
  const order: Motif[] = ['cards', 'matrix', 'tree', 'layers', 'curve', 'timeline'];
  return order[(index + t.length) % order.length];
}

interface Props {
  title: string;
  index: number;
  className?: string;
}

/**
 * Each subject keeps a small line-drawn emblem. The motif is picked from the
 * subject's name and falls back to its position on the long desk.
 */
export function SubjectMark({ title, index, className }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const motif = pickMotif(title, index);
  return (
    <svg
      viewBox="0 0 150 92"
      className={className}
      role="img"
      aria-label={`${title || '科目'}的线稿符号`}
    >
      <g className="mark-ink" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        {motif === 'matrix' ? (
          <>
            <path d="M38 14 H28 V78 H38 M112 14 H122 V78 H112" />
            <g fill="currentColor" stroke="none">
              {[0, 1, 2, 3].map((c) =>
                [0, 1, 2].map((r) => <circle key={`${c}-${r}`} cx={48 + c * 18} cy={28 + r * 18} r="2.4" />)
              )}
            </g>
            <path className="mark-blue" d="M46 74 C 66 68, 90 68, 110 74" strokeWidth="2.6" />
            <text x="78" y="89" textAnchor="middle" className="mark-blue-text" fontSize="9" fontWeight="700">r(A)</text>
          </>
        ) : null}

        {motif === 'layers' ? (
          <>
            <rect x="32" y="8" width="86" height="20" rx="1" />
            <rect x="32" y="43" width="86" height="20" rx="1" />
            <path className="mark-blue" d="M32 65 H118" strokeWidth="2.2" />
            <path d="M75 28 V43 M75 63 V72 M66 72 H84" strokeDasharray="2 3" />
            <circle cx="75" cy="79" r="8" className="mark-blue" />
            <path d="M45 18 H69 M90 18 H106 M45 53 H63 M92 53 H108" />
          </>
        ) : null}

        {motif === 'tree' ? (
          <>
            <rect x="56" y="6" width="38" height="18" rx="1" />
            <rect x="14" y="42" width="42" height="18" rx="1" />
            <rect x="94" y="42" width="42" height="18" rx="1" />
            <rect x="8" y="74" width="38" height="14" rx="1" />
            <rect x="104" y="74" width="38" height="14" rx="1" />
            <path d="M75 24 V33 M35 42 V33 H115 V42 M35 60 V68 H27 V74 M115 60 V68 H123 V74" />
            <path className="mark-blue" d="M66 15 H84" strokeWidth="2.4" />
          </>
        ) : null}

        {motif === 'curve' ? (
          <>
            <path d="M12 70 H138 M76 70 V12" />
            <path className="mark-blue" d="M18 70 C 40 70, 46 22, 76 22 C 106 22, 112 70, 134 70" strokeWidth="2.2" />
            <path d="M56 70 V40 M96 70 V40" strokeDasharray="2 4" />
            <circle cx="76" cy="36" r="5" className="mark-blue" />
            <path d="M30 84 H42 M70 84 H82 M110 84 H122" />
          </>
        ) : null}

        {motif === 'timeline' ? (
          <>
            <path d="M10 56 L138 28" />
            <circle cx="34" cy="50" r="5" className="mark-ink-bg" fill="var(--card, #f8f7f2)" />
            <circle cx="76" cy="41" r="5" className="mark-ink-bg" fill="var(--card, #f8f7f2)" />
            <circle cx="118" cy="32" r="5" className="mark-ink-bg" fill="var(--card, #f8f7f2)" />
            <circle cx="118" cy="32" r="11" className="mark-blue" />
            <path d="M22 68 H44 M64 59 H88 M104 50 H130" />
            <path d="M34 61 V66 M76 52 V57 M118 49 V54" strokeDasharray="2 3" />
          </>
        ) : null}

        {motif === 'cards' ? (
          <>
            <rect x="26" y="18" width="58" height="62" rx="2" transform="rotate(-5 55 49)" />
            <rect x="42" y="12" width="62" height="66" rx="2" transform="rotate(2 73 45)" fill="var(--card, #f8f7f2)" />
            <rect x="60" y="10" width="60" height="68" rx="2" transform="rotate(7 90 44)" fill="var(--card, #f8f7f2)" />
            <path className="mark-blue" d="M72 26 H108 M70 38 H100" strokeWidth="2.4" />
            <path d="M68 52 H104 M66 64 H92" />
            <path className="mark-blue" d="M76 80 l14 10 14 -10" strokeWidth="2" />
          </>
        ) : null}
      </g>
    </svg>
  );
}
