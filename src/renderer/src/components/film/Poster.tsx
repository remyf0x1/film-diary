import { useEffect, useState } from 'react'
import { cn, displayTitle, hashHue, initials, posterUrl } from '@/lib/format'

/**
 * Постер 2:3. Если файла нет или он не загрузился, рисуется типографская заглушка
 * в акцентном цвете записи — библиотека остаётся визуальной и без интернета.
 * Размер шрифта привязан к ширине карточки (container query), поэтому длинные
 * названия не вылезают за край.
 */
export function Poster({
  title,
  posterPath,
  accentColor,
  className,
  imgClassName,
  compact
}: {
  title: { titleLocalized: string; titleOriginal: string }
  posterPath: string | null
  accentColor: string | null
  className?: string
  imgClassName?: string
  compact?: boolean
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
  }, [posterPath])

  const url = posterUrl(posterPath)
  const name = displayTitle(title)
  const color = accentColor || `hsl(${hashHue(name)} 34% 36%)`

  return (
    <div
      className={cn(
        'relative aspect-[2/3] w-full overflow-hidden rounded-md bg-surface2 [container-type:inline-size]',
        'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-black/10 dark:after:ring-white/10',
        className
      )}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={name}
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
          className={cn('h-full w-full object-cover', imgClassName)}
        />
      ) : (
        <div
          className="absolute inset-0 flex flex-col justify-end overflow-hidden"
          style={{
            padding: compact ? '7%' : '9%',
            background: `linear-gradient(165deg, ${color} 0%, color-mix(in oklab, ${color} 52%, #0b0a09) 78%, #0b0a09 130%)`
          }}
        >
          <div className="pointer-events-none absolute inset-[5%] rounded-[3px] border border-white/12" />
          {compact ? (
            // на миниатюрах текст нечитаем — показываем монограмму
            <div className="absolute inset-0 flex items-center justify-center pb-[4%]">
              <span
                className="font-display font-semibold leading-none text-white/90"
                style={{ fontSize: 'clamp(11px, 40cqw, 24px)' }}
              >
                {initials(name) || name.slice(0, 1)}
              </span>
            </div>
          ) : (
            <>
              <div className="pointer-events-none absolute left-[9%] top-[9%] h-[2px] w-[14%] rounded-full bg-white/35" aria-hidden />
              <div
                className="relative overflow-hidden font-display font-medium leading-[1.12] text-white/95 [hyphens:auto] [overflow-wrap:anywhere]"
                style={{
                  fontSize: 'clamp(11px, 10.5cqw, 28px)',
                  display: '-webkit-box',
                  WebkitLineClamp: 4,
                  WebkitBoxOrient: 'vertical',
                  textWrap: 'balance'
                } as React.CSSProperties}
              >
                {name}
              </div>
              <div className="relative mt-[6%] h-px w-[18%] bg-white/35" />
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function PosterSkeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton aspect-[2/3] w-full rounded-md', className)} />
}
