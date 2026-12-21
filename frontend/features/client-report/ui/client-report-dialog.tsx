'use client';

import * as React from 'react';
import { Check, Copy, Send, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import type { WorkerClient } from '@/entities/client/model/types';
import { useWorkSessionsQuery } from '@/entities/work-session/api/work-session.queries';
import { getApiErrorMessage } from '@/shared/api/http-client';
import { copyText } from '@/shared/lib/copy-text';
import { addDays, getStartOfWeek, isWeekend, toDateKey } from '@/shared/lib/date';
import { cn } from '@/shared/lib/utils';
import {
  buildReportText,
  formatReportRange,
  getTelegramShareUrl,
  summarizeReport,
  type ReportRange,
} from '../lib/build-report';

// iOS Safari: у поля даты своя минимальная ширина и текст по центру — без этого оно вылезает из колонки.
const DATE_INPUT_CLASS =
  'h-11 min-w-0 appearance-none text-base [&::-webkit-date-and-time-value]:text-left';

type PeriodPreset = 'current' | 'previous' | 'two-weeks' | 'custom';

const PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: 'current', label: 'Эта неделя' },
  { value: 'previous', label: 'Прошлая' },
  { value: 'two-weeks', label: '2 недели' },
  { value: 'custom', label: 'Свой период' },
];

/** Кнопка «Отправить отчёт» в карточке клиента и шторка с выбором периода. */
export function ClientReportDialog({ client }: { client: WorkerClient }) {
  const [open, setOpen] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" className="w-full">
          <Send />
          Отправить отчёт
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        {/* Содержимое монтируется только при открытии: смены грузятся, когда шторка открыта. */}
        <ClientReportContent client={client} />
      </DialogContent>
    </Dialog>
  );
}

function ClientReportContent({ client }: { client: WorkerClient }) {
  const presetRanges = React.useMemo(() => getPresetRanges(new Date()), []);
  // В выходные обычно отчитываются за текущую неделю, в будни — за прошлую.
  const [preset, setPreset] = React.useState<PeriodPreset>(() =>
    isWeekend(new Date()) ? 'current' : 'previous',
  );
  const [custom, setCustom] = React.useState<ReportRange>(presetRanges['two-weeks']);
  // Состояние копирования привязано к тексту: сменился период — кнопка снова «Скопировать».
  const [copyResult, setCopyResult] = React.useState<{
    text: string;
    state: 'copied' | 'failed';
  } | null>(null);

  const customError =
    preset === 'custom' && (!custom.dateFrom || !custom.dateTo)
      ? 'Выбери обе даты'
      : preset === 'custom' && custom.dateFrom > custom.dateTo
        ? 'Начало периода позже конца'
        : null;
  const range = preset === 'custom' ? custom : presetRanges[preset];
  const sessionsQuery = useWorkSessionsQuery(range, { enabled: !customError });

  const summary = sessionsQuery.data
    ? summarizeReport(sessionsQuery.data, client.id, range)
    : null;
  const canSend = !customError && summary !== null && summary.sessions.length > 0;
  const text = canSend ? buildReportText(range, summary) : '';
  // Системное «Поделиться» Safari даёт только по HTTPS; появится само, когда он будет.
  const canUseSystemShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyState = copyResult?.text === text ? copyResult.state : 'idle';

  React.useEffect(() => {
    if (!copyResult) {
      return;
    }

    const timer = window.setTimeout(() => setCopyResult(null), 2000);

    return () => window.clearTimeout(timer);
  }, [copyResult]);

  const copyReport = async () => {
    setCopyResult({ text, state: (await copyText(text)) ? 'copied' : 'failed' });
  };

  const shareReport = async () => {
    try {
      await navigator.share({ text });
    } catch {
      // Няня закрыла меню «Поделиться» — ничего делать не нужно.
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Отчёт для клиента</DialogTitle>
        <DialogDescription>
          {client.name}. В отчёт попадают только отработанные смены и траты, без комментариев.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Период отчёта">
          {PRESETS.map((item) => (
            <Button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={preset === item.value}
              size="lg"
              variant={preset === item.value ? 'default' : 'outline'}
              onClick={() => setPreset(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        {preset === 'custom' ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0 space-y-1">
                <Label htmlFor="report-from">С</Label>
                <Input
                  id="report-from"
                  type="date"
                  className={DATE_INPUT_CLASS}
                  value={custom.dateFrom}
                  max={custom.dateTo || undefined}
                  onChange={(event) => setCustom({ ...custom, dateFrom: event.target.value })}
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label htmlFor="report-to">По</Label>
                <Input
                  id="report-to"
                  type="date"
                  className={DATE_INPUT_CLASS}
                  value={custom.dateTo}
                  min={custom.dateFrom || undefined}
                  onChange={(event) => setCustom({ ...custom, dateTo: event.target.value })}
                />
              </div>
            </div>
            {customError && <p className="text-sm text-destructive">{customError}</p>}
          </div>
        ) : (
          <p className="text-center text-base font-semibold">{formatReportRange(range)}</p>
        )}
      </div>

      {!customError && sessionsQuery.isError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {getApiErrorMessage(sessionsQuery.error)}
        </p>
      )}

      {!customError && !sessionsQuery.isError && (
        <div className="space-y-2">
          {summary === null ? (
            <Skeleton className="h-40 w-full" />
          ) : summary.sessions.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
              В этом периоде нет отработанных смен — отправлять нечего.
            </p>
          ) : (
            <pre
              aria-label="Текст отчёта"
              className="max-h-72 overflow-y-auto rounded-md bg-muted/70 px-3 py-2 font-sans text-sm leading-6 break-words whitespace-pre-wrap"
            >
              {text}
            </pre>
          )}

          {summary !== null && summary.pendingCount > 0 && (
            <p className="rounded-md border border-warning/25 bg-warning/10 px-3 py-2 text-sm">
              {formatPendingWarning(summary.pendingCount)}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-2">
        {canSend ? (
          <Button asChild size="lg">
            <a href={getTelegramShareUrl(text)} target="_blank" rel="noopener noreferrer">
              <Send />
              Отправить в Telegram
            </a>
          </Button>
        ) : (
          <Button size="lg" disabled>
            <Send />
            Отправить в Telegram
          </Button>
        )}
        <div className={cn('grid gap-2', canUseSystemShare && 'grid-cols-2')}>
          <Button
            type="button"
            size="lg"
            variant="outline"
            disabled={!canSend}
            onClick={() => void copyReport()}
          >
            {copyState === 'copied' ? <Check /> : <Copy />}
            {copyState === 'copied'
              ? 'Скопировано'
              : copyState === 'failed'
                ? 'Не вышло'
                : 'Скопировать текст'}
          </Button>
          {canUseSystemShare && (
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={!canSend}
              onClick={() => void shareReport()}
            >
              <Share2 />
              Другое
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

function getPresetRanges(today: Date): Record<Exclude<PeriodPreset, 'custom'>, ReportRange> {
  const currentWeekStart = getStartOfWeek(today);
  const previousWeekStart = addDays(currentWeekStart, -7);
  const currentWeekEnd = addDays(currentWeekStart, 6);

  return {
    current: { dateFrom: toDateKey(currentWeekStart), dateTo: toDateKey(currentWeekEnd) },
    previous: {
      dateFrom: toDateKey(previousWeekStart),
      dateTo: toDateKey(addDays(previousWeekStart, 6)),
    },
    'two-weeks': { dateFrom: toDateKey(previousWeekStart), dateTo: toDateKey(currentWeekEnd) },
  };
}

function formatPendingWarning(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word =
    mod10 === 1 && mod100 !== 11
      ? 'смена'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'смены'
        : 'смен';
  const verb = count === 1 || (mod10 === 1 && mod100 !== 11) ? 'не попадёт' : 'не попадут';

  return `${count} ${word} в этом периоде ещё в плане и ${verb} в отчёт. Если они отработаны — отметь их в расписании.`;
}
