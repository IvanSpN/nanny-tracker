'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  KeyRound,
  LogOut,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingStatus } from '@/components/ui/spinner';
import { useCurrentClientQuery } from '@/entities/client/api/client.queries';
import { logout } from '@/entities/session/model/logout';
import { useSessionStore } from '@/entities/session/model/use-session-store';
import { useWorkSessionsQuery } from '@/entities/work-session/api/work-session.queries';
import type { WorkSession } from '@/entities/work-session/model/types';
import { authApi } from '@/features/auth/api/auth.api';
import { getApiErrorMessage } from '@/shared/api/http-client';
import {
  addWeeks,
  formatDay,
  formatDayRange,
  formatFullWeekday,
  getStartOfWeek,
  getWeekDays,
  toDateKey,
} from '@/shared/lib/date';
import { formatHours, formatMoney } from '@/shared/lib/money';
import { cn } from '@/shared/lib/utils';
import { useNavigationStore, type ClientTab } from '@/shared/store/use-navigation-store';

const passwordSchema = z
  .object({
    oldPassword: z.string().min(1, 'Введи текущий пароль'),
    newPassword: z.string().min(8, 'Минимум 8 символов'),
    repeatPassword: z.string().min(1, 'Повтори новый пароль'),
  })
  .refine((values) => values.newPassword === values.repeatPassword, {
    message: 'Пароли не совпадают',
    path: ['repeatPassword'],
  });

type PasswordValues = z.infer<typeof passwordSchema>;

const clientNavigation: Array<{
  value: ClientTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: 'week',
    label: 'Неделя',
    icon: CalendarDays,
  },
  {
    value: 'profile',
    label: 'Профиль',
    icon: UserRound,
  },
];

export function ClientCabinetScreen() {
  const clientTab = useNavigationStore((state) => state.clientTab);
  const setClientTab = useNavigationStore((state) => state.setClientTab);
  const user = useSessionStore((state) => state.user);
  const currentClientQuery = useCurrentClientQuery();
  const client = currentClientQuery.data;

  return (
    // Снизу — место под нижнее меню и полоску «домой», сверху — под Dynamic Island.
    <div className="min-h-dvh bg-app-surface pb-[calc(6rem+env(safe-area-inset-bottom))] text-foreground">
      <main className="mx-auto w-full max-w-3xl px-4 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-5 sm:px-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">Кабинет клиента</p>
            {currentClientQuery.isPending ? (
              <Skeleton className="my-1 h-7 w-40" />
            ) : (
              <h1 className="text-2xl font-semibold tracking-normal break-words">
                {client?.name ?? 'Клиент'}
              </h1>
            )}
          </div>
          <Button variant="outline" size="lg" className="shrink-0 px-4" onClick={logout}>
            Выйти
          </Button>
        </div>

        {currentClientQuery.isError && (
          <ErrorBox>{getApiErrorMessage(currentClientQuery.error)}</ErrorBox>
        )}

        {clientTab === 'week' && user?.isInitialPasswordChanged === false && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-warning/25 bg-warning/10 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Смени временный пароль</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Его видела няня, когда создавала доступ.
              </p>
            </div>
            <Button
              variant="outline"
              size="lg"
              className="shrink-0 px-4"
              onClick={() => setClientTab('profile')}
            >
              Сменить
            </Button>
          </div>
        )}

        {clientTab === 'week' && <ClientWeek />}
        {clientTab === 'profile' && <ClientProfile />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-lg backdrop-blur">
        <div className="mx-auto grid max-w-md grid-cols-2 gap-1">
          {clientNavigation.map((item) => {
            const Icon = item.icon;
            const isActive = clientTab === item.value;

            return (
              <button
                key={item.value}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium text-muted-foreground transition-colors',
                  isActive && 'bg-primary/10 text-primary',
                )}
                onClick={() => setClientTab(item.value)}
              >
                <Icon className="size-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/**
 * Неделя клиента: только отработанные смены (бэк отдаёт клиенту только их).
 * Листается назад кнопками или свайпом, в будущее — нельзя: там ещё нечего показывать.
 */
function ClientWeek() {
  const [weekOffset, setWeekOffset] = React.useState(0);
  const touchStart = React.useRef<{ x: number; y: number } | null>(null);
  const currentWeekStart = React.useMemo(() => getStartOfWeek(new Date()), []);
  const todayKey = React.useMemo(() => toDateKey(new Date()), []);
  const weekDays = getWeekDays(addWeeks(currentWeekStart, weekOffset));
  const workSessionsQuery = useWorkSessionsQuery({
    dateFrom: toDateKey(weekDays[0]),
    dateTo: toDateKey(weekDays[6]),
  });
  const sessions = (workSessionsQuery.data ?? [])
    .filter((session) => session.status === 'confirmed')
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const isLoading = workSessionsQuery.isPending;
  const weekHours = sum(sessions.map((session) => session.hours));
  const weekWorkAmount = sum(sessions.map((session) => session.amount));
  const weekExpensesAmount = sum(sessions.map((session) => session.expensesAmount));
  const weekTotalAmount = sum(sessions.map((session) => session.totalAmount));

  const goToWeek = (offset: number) => setWeekOffset(Math.min(0, offset));

  return (
    <div
      aria-busy={isLoading}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        const touch = event.changedTouches[0];
        touchStart.current = null;

        if (!start || !touch) {
          return;
        }

        const deltaX = touch.clientX - start.x;
        const deltaY = touch.clientY - start.y;

        if (Math.abs(deltaX) > 56 && Math.abs(deltaX) > Math.abs(deltaY)) {
          goToWeek(weekOffset + (deltaX < 0 ? 1 : -1));
        }
      }}
    >
      <LoadingStatus active={isLoading} label="Загружаем смены…" />

      <div className="mb-3 grid grid-cols-[auto_1fr_auto] items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          className="size-11"
          aria-label="Предыдущая неделя"
          onClick={() => goToWeek(weekOffset - 1)}
        >
          <ChevronLeft />
        </Button>
        <div className="min-w-0 text-center">
          <p className="text-lg leading-tight font-semibold">
            {formatDayRange(weekDays[0], weekDays[6])}
          </p>
          <p className="text-sm text-muted-foreground">{getWeekCaption(weekOffset)}</p>
        </div>
        <Button
          variant="outline"
          size="icon"
          className="size-11"
          aria-label="Следующая неделя"
          disabled={weekOffset >= 0}
          onClick={() => goToWeek(weekOffset + 1)}
        >
          <ChevronRight />
        </Button>
      </div>

      {weekOffset < 0 && (
        <Button variant="ghost" className="mb-3 h-11 w-full" onClick={() => goToWeek(0)}>
          Вернуться к текущей неделе
        </Button>
      )}

      {workSessionsQuery.isError && (
        <ErrorBox>{getApiErrorMessage(workSessionsQuery.error)}</ErrorBox>
      )}

      <div className="mb-4 grid grid-cols-2 gap-2">
        <WeekMetric
          icon={Clock3}
          title="Часы за неделю"
          value={formatHours(weekHours)}
          isLoading={isLoading}
        />
        <WeekMetric
          icon={Banknote}
          title="К оплате"
          value={formatMoney(weekTotalAmount)}
          isLoading={isLoading}
          footnote={
            weekExpensesAmount > 0 ? (
              // Переносим строку только между частями, а не посреди суммы.
              <>
                <span className="whitespace-nowrap">работа {formatMoney(weekWorkAmount)}</span>{' '}
                <span className="whitespace-nowrap">+ траты {formatMoney(weekExpensesAmount)}</span>
              </>
            ) : undefined
          }
        />
      </div>

      <div className="space-y-2">
        {weekDays.map((day) => {
          const dateKey = toDateKey(day);

          return (
            <ClientDay
              key={dateKey}
              day={day}
              isToday={dateKey === todayKey}
              isLoading={isLoading}
              sessions={sessions.filter((session) => session.workDate === dateKey)}
            />
          );
        })}
      </div>
    </div>
  );
}

function ClientDay({
  day,
  isToday,
  isLoading,
  sessions,
}: {
  day: Date;
  isToday: boolean;
  isLoading: boolean;
  sessions: WorkSession[];
}) {
  const title = (
    <h2 className="min-w-0 text-base leading-tight">
      <span className="font-semibold capitalize">{formatFullWeekday(day)}</span>
      <span className="text-muted-foreground">
        , <span className="whitespace-nowrap">{formatDay(day)}</span>
      </span>
    </h2>
  );

  if (isLoading) {
    return (
      <section className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border bg-card px-3">
        {title}
        <Skeleton className="h-4 w-20 shrink-0" />
      </section>
    );
  }

  if (sessions.length === 0) {
    return (
      <section
        aria-current={isToday ? 'date' : undefined}
        className={cn(
          'flex min-h-12 items-center justify-between gap-3 rounded-lg border border-dashed border-border px-3 py-2',
          isToday && 'ring-2 ring-primary/40',
        )}
      >
        {title}
        <span className="shrink-0 text-sm text-muted-foreground">нет смены</span>
      </section>
    );
  }

  const dayHours = sum(sessions.map((session) => session.hours));
  const dayTotal = sum(sessions.map((session) => session.totalAmount));

  return (
    <section
      aria-current={isToday ? 'date' : undefined}
      className={cn(
        'rounded-lg border border-success/25 bg-card p-3',
        isToday && 'ring-2 ring-primary/40',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        {title}
        <p className="shrink-0 text-right text-sm font-semibold whitespace-nowrap text-success tabular-nums">
          {formatHours(dayHours)} · {formatMoney(dayTotal)}
        </p>
      </div>

      <div className="mt-2 space-y-2">
        {sessions.map((session) => (
          <div key={session.id} className="rounded-md bg-muted/70 px-3 py-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-base tabular-nums">
                <span className="font-semibold">
                  {session.startTime}–{session.endTime}
                </span>
                <span className="text-muted-foreground"> · {formatHours(session.hours)}</span>
              </p>
              <p className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                {formatMoney(session.amount)}
              </p>
            </div>

            {session.expenses.length > 0 && (
              <ul className="mt-1.5 space-y-1 border-t border-border/60 pt-1.5">
                {session.expenses.map((expense) => (
                  <li
                    key={expense.id}
                    className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground"
                  >
                    <span className="min-w-0 break-words">
                      <Wallet className="mr-1.5 inline-block size-3.5 align-[-0.1em]" aria-hidden />
                      {expense.description}
                    </span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums">
                      +{formatMoney(expense.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function WeekMetric({
  icon: Icon,
  title,
  value,
  footnote,
  isLoading,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  value: string;
  footnote?: React.ReactNode;
  isLoading: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-3">
        <div className="mb-2 flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-4" />
        </div>
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        {isLoading ? (
          <Skeleton className="mt-1 h-7 w-24" />
        ) : (
          <p className="text-xl font-semibold whitespace-nowrap tabular-nums">{value}</p>
        )}
        {!isLoading && footnote && (
          <p className="mt-1 text-xs leading-snug text-muted-foreground">{footnote}</p>
        )}
      </CardContent>
    </Card>
  );
}

function ClientProfile() {
  const user = useSessionStore((state) => state.user);
  const setUser = useSessionStore((state) => state.setUser);
  const [saved, setSaved] = React.useState(false);
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      oldPassword: '',
      newPassword: '',
      repeatPassword: '',
    },
  });
  const changePasswordMutation = useMutation({
    mutationFn: (values: PasswordValues) =>
      authApi.changePassword({
        oldPassword: values.oldPassword,
        newPassword: values.newPassword,
      }),
    onSuccess: (updatedUser) => {
      setUser(user ? { ...user, ...updatedUser } : updatedUser);
      setSaved(true);
      form.reset();
    },
  });
  const errors = form.formState.errors;

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-border bg-card p-4">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="size-4 text-primary" />
          <h2 className="font-semibold">Смена пароля</h2>
        </div>
        <form
          className="space-y-3"
          noValidate
          onSubmit={form.handleSubmit((values) => {
            setSaved(false);
            changePasswordMutation.mutate(values);
          })}
        >
          {/* Логин — для менеджеров паролей: так они понимают, к какой учётке относится пароль. */}
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={user?.login ?? ''}
            readOnly
            hidden
          />
          <PasswordField
            id="old-password"
            label="Текущий пароль"
            autoComplete="current-password"
            error={errors.oldPassword?.message}
            {...form.register('oldPassword')}
          />
          <PasswordField
            id="new-password"
            label="Новый пароль"
            autoComplete="new-password"
            error={errors.newPassword?.message}
            {...form.register('newPassword')}
          />
          <PasswordField
            id="repeat-password"
            label="Повтори новый пароль"
            autoComplete="new-password"
            error={errors.repeatPassword?.message}
            {...form.register('repeatPassword')}
          />

          {changePasswordMutation.isError && (
            <p className="text-sm text-destructive">
              {getApiErrorMessage(changePasswordMutation.error)}
            </p>
          )}
          {saved && <p className="text-sm font-medium text-success">Пароль изменён</p>}

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={changePasswordMutation.isPending}
          >
            Сохранить пароль
          </Button>
        </form>
      </section>

      <Button variant="outline" size="lg" className="w-full" onClick={logout}>
        <LogOut />
        Выйти
      </Button>
    </div>
  );
}

function PasswordField({
  id,
  label,
  error,
  ...inputProps
}: React.ComponentProps<'input'> & { id: string; label: string; error?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        className="h-11"
        aria-invalid={error ? true : undefined}
        {...inputProps}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      {children}
    </div>
  );
}

function getWeekCaption(weekOffset: number) {
  if (weekOffset === 0) {
    return 'Текущая неделя';
  }

  if (weekOffset === -1) {
    return 'Прошлая неделя';
  }

  return `${-weekOffset} нед. назад`;
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}
