/**
 * DiscountZone — purchase-based rewards in the coupon section.
 *
 * Shows the live weekly / monthly top buyers (top 5 or top 10), the signed-in
 * customer's rank and personal reward coupon, plus any active public offers.
 * Reward coupons are issued by /api/loyalty only after admin approval and locked to the customer.
 */
import { Link } from 'react-router-dom'
import {
  Check,
  Clock,
  Crown,
  Loader2,
  RefreshCw,
  Sparkles,
  Tag,
  TrendingUp,
  Trophy,
  User
} from 'lucide-react'
import { describeCoupon, type AppliedCoupon } from '@/lib/couponMath'
import type { DiscountZoneState } from '@/hooks/useDiscountZone'
import type { LoyaltyCoupon, LoyaltyReward } from '@/lib/api'

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function publicOffer(c: LoyaltyCoupon): AppliedCoupon {
  return {
    code: c.code,
    type: c.type,
    value: c.value,
    minOrder: c.minOrder,
    maxDiscount: c.maxDiscount,
    expiresAt: c.expiresAt,
    isReward: false,
    eligibility: c.eligibility === 'criteria' ? 'criteria' : 'general',
    minItems: Number(c.minItems || 0),
    ruleOptions: Array.isArray(c.ruleOptions) ? c.ruleOptions : [],
    customRule: c.customRule ?? null
  }
}

function rewardOffer(r: LoyaltyReward): AppliedCoupon {
  return {
    code: r.code,
    type: 'percentage',
    value: r.value,
    minOrder: r.minOrder,
    maxDiscount: r.maxDiscount,
    expiresAt: r.expiresAt,
    isReward: true
  }
}

function rankClasses(rank: number): string {
  if (rank === 1) return 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300'
  if (rank === 2) return 'bg-slate-200 text-slate-600 dark:bg-slate-400/15 dark:text-slate-200'
  if (rank === 3) return 'bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300'
  return 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400'
}

export function DiscountZone({
  zone,
  className = ''
}: {
  zone: DiscountZoneState
  className?: string
}) {
  const {
    period,
    setPeriod,
    limit,
    setLimit,
    data,
    loading,
    error,
    reload,
    applied,
    applyOffer
  } = zone

  const periodWord = period === 'weekly' ? 'this week' : 'this month'
  const current = data?.currentUser ?? null
  const signedIn = Boolean(data?.signedIn)
  const reward = current?.reward && !current.reward.used ? current.reward : null
  const rewardUsed = Boolean(current?.reward?.used)
  const rewardApplied = Boolean(reward && applied?.code === reward.code && zone.discount > 0)
  const rows = data?.topCustomers ?? []

  const firstLoad = loading && !data

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 ${className}`}
      aria-label="Purchase rewards discount zone"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-sm shadow-rose-500/25">
            <Trophy className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-extrabold leading-tight text-slate-900">
              Discount Zone
              <Sparkles className="h-3 w-3 text-amber-500" />
            </div>
            <div className="text-[10.5px] text-slate-500">
              Top buyer rewards from real purchases
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={reload}
          title="Refresh rankings"
          aria-label="Refresh rankings"
          className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white hover:text-rose-600"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Period + limit toggles */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-lg bg-slate-200/70 p-0.5"
          role="group"
          aria-label="Reward period"
        >
          {(['weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              aria-pressed={period === p}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold capitalize transition-all ${
                period === p
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div
          className="inline-flex rounded-lg bg-slate-200/70 p-0.5"
          role="group"
          aria-label="Leaderboard size"
        >
          {([5, 10] as const).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setLimit(n)}
              aria-pressed={limit === n}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-all ${
                limit === n
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Top {n}
            </button>
          ))}
        </div>
      </div>

      {firstLoad ? (
        <div className="mt-3 space-y-2" aria-hidden="true">
          <div className="h-20 animate-pulse rounded-xl bg-slate-200/60" />
          <div className="h-8 animate-pulse rounded-xl bg-slate-200/50" />
          <div className="h-8 animate-pulse rounded-xl bg-slate-200/40" />
        </div>
      ) : error && !data ? (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[11.5px] text-red-700">
          {error}{' '}
          <button type="button" onClick={reload} className="font-bold underline underline-offset-2">
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Customer standing / reward */}
          <div className="mt-3">
            {!signedIn ? (
              <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                <div className="text-[11.5px] leading-relaxed text-slate-600">
                  <span className="font-bold text-slate-800">Sign in</span> with the account you
                  order with to see your rank and unlock a personal reward coupon.{' '}
                  <Link
                    to="/auth"
                    className="font-bold text-rose-600 underline underline-offset-2 hover:text-rose-700"
                  >
                    Sign in
                  </Link>
                </div>
              </div>
            ) : reward && current ? (
              <div className="rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50 via-amber-50 to-fuchsia-50 p-3.5 dark:border-rose-500/25 dark:from-rose-500/10 dark:via-amber-500/10 dark:to-fuchsia-500/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-rose-600">
                    <Crown className="h-3.5 w-3.5" /> {reward.label}
                  </span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">
                    You&apos;re #{current.rank}
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[22px] font-black leading-none tracking-tight text-slate-900">
                      {reward.value}% OFF
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-600">
                      up to {formatINR(reward.maxDiscount)} · min order{' '}
                      {formatINR(reward.minOrder)}
                    </div>
                  </div>
                  {rewardApplied ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white">
                      <Check className="h-3.5 w-3.5" /> Applied
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => applyOffer(rewardOffer(reward))}
                      className="shrink-0 rounded-lg bg-rose-600 px-3 py-2 text-[11px] font-bold text-white shadow-sm shadow-rose-600/25 transition-colors hover:bg-rose-700"
                    >
                      Apply reward
                    </button>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-dashed border-rose-300 bg-white/80 px-2 py-1 font-mono text-[10.5px] font-bold tracking-wide text-rose-700 dark:border-rose-400/40 dark:bg-white/5 dark:text-rose-300">
                    {reward.code}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                    <Clock className="h-3 w-3" /> Valid till {formatDate(reward.expiresAt)} · 1 use
                    · locked to your account
                  </span>
                </div>
                {current.rank != null && current.rank > 5 && current.toTop5 != null && current.toTop5 > 0 && (
                  <div className="mt-2 flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-600">
                    <TrendingUp className="h-3 w-3 text-rose-500" />
                    Spend {formatINR(current.toTop5)} more {periodWord} to reach Top 5 (15% OFF up to
                    ₹750)
                  </div>
                )}
              </div>
            ) : current ? (
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-600">
                {current.rank != null ? (
                  <>
                    <span className="font-bold text-slate-900">
                      You&apos;re #{current.rank} {periodWord}
                    </span>{' '}
                    · {formatINR(current.totalSpent)} spent across {current.orders}{' '}
                    order{current.orders === 1 ? '' : 's'}.
                  </>
                ) : (
                  <span className="font-bold text-slate-900">
                    You&apos;re not on the leaderboard {periodWord} yet.
                  </span>
                )}{' '}
                {rewardUsed
                  ? `Your ${period} reward coupon has already been used — a fresh one unlocks next ${period === 'weekly' ? 'week' : 'month'}.`
                  : current.rank != null && current.rank > 10 && current.toTop10 != null ? (
                    <>
                      Spend{' '}
                      <span className="font-bold text-rose-600">
                        {formatINR(current.toTop10)}
                      </span>{' '}
                      more to enter the Top 10 reward zone.
                    </>
                  ) : current.rank == null && data?.top10Cutoff != null && current.toTop10 != null ? (
                    <>
                      Spend{' '}
                      <span className="font-bold text-rose-600">
                        {formatINR(current.toTop10)}
                      </span>{' '}
                      {periodWord} to enter the Top 10 reward zone.
                    </>
                  ) : (
                    <>Place a confirmed order to enter the rankings and unlock up to 15% OFF.</>
                  )}
              </div>
            ) : null}
          </div>

          {/* Leaderboard */}
          <div className="mt-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
                <Crown className="h-3 w-3 text-amber-500" /> Top {limit} buyers {periodWord}
              </div>
              <span className="text-[10px] text-slate-400">
                Ranked by total spent
              </span>
            </div>
            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-[11px] text-slate-500">
                No confirmed orders {periodWord} yet — be the first on the board.
              </div>
            ) : (
              <div className="max-h-[228px] space-y-1 overflow-y-auto pr-0.5">
                {rows.map((row) => (
                  <div
                    key={`${row.rank}-${row.name}`}
                    className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${
                      row.isCurrentUser
                        ? 'bg-rose-50 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:ring-rose-500/30'
                        : ''
                    }`}
                  >
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[10.5px] font-extrabold ${rankClasses(row.rank)}`}
                    >
                      {row.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-bold text-slate-800">
                        {row.name}
                        {row.isCurrentUser && (
                          <span className="ml-1 text-[10px] font-extrabold text-rose-600">
                            · You
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {row.orders} order{row.orders === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[11.5px] font-extrabold text-slate-900">
                        {formatINR(row.totalSpent)}
                      </div>
                      <div className="text-[9.5px] font-semibold text-slate-400">
                        {row.rank <= 5 ? '15% OFF reward' : '10% OFF reward'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px] font-semibold text-slate-500">
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <span className="font-extrabold text-slate-800">Top 5</span> · 15% OFF up to ₹750
                <div className="font-medium text-slate-400">Min order ₹999</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <span className="font-extrabold text-slate-800">Top 10</span> · 10% OFF up to ₹500
                <div className="font-medium text-slate-400">Min order ₹799</div>
              </div>
            </div>
          </div>

          {/* Public coupon chips */}
          {data && data.coupons.length > 0 && (
            <div className="mt-3.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500">
                <Tag className="h-3 w-3 text-rose-500" /> More offers
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.coupons.slice(0, 6).map((c) => {
                  const active = applied?.code === c.code && zone.discount > 0
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => applyOffer(publicOffer(c))}
                      aria-pressed={active}
                      title={`${c.code}: ${describeCoupon(c)}${c.expiresAt ? ` · expires ${formatDate(c.expiresAt)}` : ''}`}
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold transition-colors ${
                        active
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-600'
                      }`}
                    >
                      {active ? (
                        <Check className="h-3 w-3 shrink-0" />
                      ) : (
                        <Tag className="h-3 w-3 shrink-0" />
                      )}
                      <span className="font-mono font-bold tracking-tight">{c.code}</span>
                      <span className="truncate font-medium text-slate-400">
                        · {describeCoupon(c)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-400">
            {loading && <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin" />}
            <span>
              Rankings use confirmed orders in the current {period === 'weekly' ? 'week (Mon–Sun)' : 'calendar month'};
              cancelled and refunded orders are excluded. Reward coupons are valid for one use and
              checked again when your order is placed.
            </span>
          </div>
        </>
      )}
    </div>
  )
}
