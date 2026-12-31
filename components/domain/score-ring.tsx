import { cn } from '@/lib/utils';
import { scoreTone } from '@/lib/format';

export function ScoreRing({
  score,
  size = 148,
  label = '质量总分',
  sublabel,
  className,
}: {
  score: number;
  size?: number;
  label?: string;
  sublabel?: string;
  className?: string;
}) {
  const safe = Math.max(0, Math.min(100, score));
  const stroke = Math.max(8, Math.round(size * 0.075));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (safe / 100) * circumference;
  const gradientId = `score-gradient-${Math.round(size)}`;
  const tone = scoreTone(safe);
  const toneColor = tone === 'good' ? '#22D3EE' : tone === 'warn' ? '#F59E0B' : '#EF4444';

  return (
    <div className={cn('flex flex-col items-center', className)}>
      <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${label} ${safe.toFixed(1)} 分（满分 100）`}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={tone === 'bad' ? '#EF4444' : '#3B82F6'} />
              <stop offset="100%" stopColor={toneColor} />
            </linearGradient>
          </defs>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#1c2942" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            className="transition-[stroke-dasharray] duration-300"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="font-semibold leading-none tracking-tight text-ink tabular"
            style={{ fontSize: Math.round(size * 0.25) }}
          >
            {safe.toFixed(1)}
          </span>
          <span className="mt-1 text-[11px] text-muted">/ 100</span>
        </div>
      </div>
      <div className="mt-2 text-center">
        <div className="text-[13px] font-medium text-ink">{label}</div>
        {sublabel ? <div className="mt-0.5 text-[11.5px] text-muted">{sublabel}</div> : null}
      </div>
    </div>
  );
}
