/**
 * AdminNotifications — approval queue for customer-facing notifications.
 *
 * Nothing is pushed to customers automatically. Order status updates,
 * loyalty rewards, and custom announcements wait here in "Pending Approval"
 * until an admin explicitly confirms via the custom dialog.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  Bell,
  Check,
  Clock,
  Gift,
  Mail,
  Megaphone,
  Package,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  Users,
  X
} from 'lucide-react'
import {
  deleteNotification,
  fetchNotificationsAdmin,
  queueNotification,
  reviewNotification,
  type NotificationAudience,
  type NotificationRecord,
  type NotificationType
} from '@/lib/api'
import { useDialog } from '@/contexts/DialogContext'
import { useToast } from '@/contexts/ToastContext'
import { describeEmailDelivery, isEmailSent } from '@/lib/orderStatus'

const DELIVERY_BADGE_STYLES: Record<string, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200'
}

type FilterTab = 'all' | 'pending' | 'approved' | 'rejected'

const TYPE_META: Record<
  NotificationType,
  { label: string; Icon: typeof Bell; pill: string }
> = {
  reward: {
    label: 'Reward',
    Icon: Gift,
    pill: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  order_update: {
    label: 'Order Update',
    Icon: Package,
    pill: 'bg-indigo-50 text-indigo-700 border-indigo-200'
  },
  offer: {
    label: 'Offer',
    Icon: Tag,
    pill: 'bg-rose-50 text-rose-600 border-rose-200'
  },
  announcement: {
    label: 'Announcement',
    Icon: Megaphone,
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function AdminNotifications({
  onPendingCountChange
}: {
  onPendingCountChange?: (count: number) => void
}) {
  const dialog = useDialog()
  const toast = useToast()
  const [items, setItems] = useState<NotificationRecord[]>([])
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [filter, setFilter] = useState<FilterTab>('pending')
  const [showCompose, setShowCompose] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState<{
    type: NotificationType
    audience: NotificationAudience
    recipientEmail: string
    recipientPhone: string
    recipientName: string
    title: string
    message: string
  }>({
    type: 'announcement',
    audience: 'all',
    recipientEmail: '',
    recipientPhone: '',
    recipientName: '',
    title: '',
    message: ''
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchNotificationsAdmin()
      setItems(data.notifications)
      setCounts(data.counts)
      onPendingCountChange?.(data.counts.pending)
    } catch (err) {
      toast.error('Failed to load notifications', err instanceof Error ? err.message : undefined)
    } finally {
      setLoading(false)
    }
  }, [onPendingCountChange, toast])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const handleCompose = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || !form.message.trim()) {
      toast.warning('Missing fields', 'Enter both a title and a message.')
      return
    }
    if (form.audience === 'customer' && !form.recipientEmail.trim() && !form.recipientPhone.trim()) {
      toast.warning('Recipient required', 'Enter a customer email or phone, or pick All Customers.')
      return
    }
    setSubmitting(true)
    try {
      await queueNotification({
        type: form.type,
        audience: form.audience,
        recipientEmail: form.audience === 'all' ? null : form.recipientEmail.trim() || null,
        recipientPhone: form.audience === 'all' ? null : form.recipientPhone.trim() || null,
        recipientName: form.audience === 'all' ? 'All Customers' : form.recipientName.trim() || null,
        title: form.title.trim(),
        message: form.message.trim()
      })
      toast.success('Queued for approval', 'Review and approve it below before sending to customers.')
      setForm({
        type: 'announcement',
        audience: 'all',
        recipientEmail: '',
        recipientPhone: '',
        recipientName: '',
        title: '',
        message: ''
      })
      setShowCompose(false)
      setFilter('pending')
      await load()
    } catch (err) {
      toast.error('Could not queue notification', err instanceof Error ? err.message : undefined)
    } finally {
      setSubmitting(false)
    }
  }

  const handleApprove = async (item: NotificationRecord) => {
    const rewardMeta = item.metadata?.reward as { code?: string; value?: number } | undefined
    const target =
      item.audience === 'all'
        ? 'all customers'
        : item.recipientName || item.recipientEmail || item.recipientPhone || 'this customer'
    const rewardNote =
      item.type === 'reward' && rewardMeta?.code
        ? `\n\nThis will also activate personal reward coupon ${rewardMeta.code} (${rewardMeta.value ?? ''}% OFF).`
        : ''
    const emailNote = item.audience === 'all'
      ? 'This broadcasts an in-app notification to all customers.'
      : item.recipientEmail
        ? `It will appear in-app and be emailed to ${item.recipientEmail}.`
        : 'No customer email is on file, so it will appear in-app only.'
    const ok = await dialog.confirm({
      title: 'Approve & send notification?',
      message: `Send "${item.title}" to ${target}?${rewardNote}\n\n${emailNote}`,
      confirmLabel: 'Approve & Send',
      cancelLabel: 'Keep Pending',
      variant: 'success'
    })
    if (!ok) return
    setBusyId(item.id)
    try {
      const res = await reviewNotification(item.id, 'approve')
      const email = res.notification.delivery?.email
      const couponNote = res.issuedCouponCode ? ` Coupon ${res.issuedCouponCode} activated.` : ''
      if (email?.status === 'sent') {
        toast.success(
          'Notification approved & emailed',
          `Visible in-app and emailed to ${email.to || target}.${couponNote}`
        )
      } else {
        toast.warning(
          'Notification approved — in-app only',
          `${email?.reason || 'Email was not sent.'}${couponNote}`
        )
      }
      await load()
    } catch (err) {
      toast.error('Approval failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusyId(null)
    }
  }

  const handleResend = async (item: NotificationRecord) => {
    if (!item.recipientEmail || item.audience === 'all') return
    setBusyId(item.id)
    try {
      const res = await reviewNotification(item.id, 'resend')
      const email = res.notification.delivery?.email
      if (email?.status === 'sent') {
        toast.success('Email resent', `Sent to ${email.to || item.recipientEmail}.`)
      } else {
        toast.warning('Email not sent', email?.reason || 'The email provider did not accept the message.')
      }
      await load()
    } catch (err) {
      toast.error('Could not resend email', err instanceof Error ? err.message : undefined)
    } finally {
      setBusyId(null)
    }
  }

  const handleReject = async (item: NotificationRecord) => {
    const ok = await dialog.confirm({
      title: 'Reject notification?',
      message: `"${item.title}" will NOT be sent to the customer.`,
      confirmLabel: 'Reject',
      cancelLabel: 'Cancel',
      variant: 'warning'
    })
    if (!ok) return
    setBusyId(item.id)
    try {
      await reviewNotification(item.id, 'reject')
      toast.info('Notification rejected', 'It will not be shown to customers.')
      await load()
    } catch (err) {
      toast.error('Could not reject notification', err instanceof Error ? err.message : undefined)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (item: NotificationRecord) => {
    const ok = await dialog.confirm({
      title: 'Delete notification record?',
      message: `Remove "${item.title}" from the notification history?`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      variant: 'danger'
    })
    if (!ok) return
    setBusyId(item.id)
    try {
      await deleteNotification(item.id)
      toast.success('Notification removed')
      await load()
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusyId(null)
    }
  }

  const visible = items.filter((item) => filter === 'all' || item.status === filter)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900">
            Notifications &amp; Approvals
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Nothing is pushed to customers automatically — review and confirm every message here. Approved
            messages appear in the customer account right away, and are emailed when a customer email is on file.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCompose((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-rose-600/20 transition-colors"
          >
            {showCompose ? <X className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
            {showCompose ? 'Close Composer' : 'Compose Notification'}
          </button>
        </div>
      </div>

      {/* Summary pills */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`text-left rounded-2xl border p-4 transition-all ${
            filter === 'pending'
              ? 'bg-amber-50 border-amber-300 shadow-sm'
              : 'bg-white border-slate-200 hover:border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Pending Approval
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">{counts.pending}</div>
        </button>
        <button
          type="button"
          onClick={() => setFilter('approved')}
          className={`text-left rounded-2xl border p-4 transition-all ${
            filter === 'approved'
              ? 'bg-emerald-50 border-emerald-300 shadow-sm'
              : 'bg-white border-slate-200 hover:border-emerald-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Approved
            </span>
            <Check className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">{counts.approved}</div>
        </button>
        <button
          type="button"
          onClick={() => setFilter('rejected')}
          className={`text-left rounded-2xl border p-4 transition-all ${
            filter === 'rejected'
              ? 'bg-red-50 border-red-300 shadow-sm'
              : 'bg-white border-slate-200 hover:border-red-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-red-600">
              Rejected
            </span>
            <X className="w-4 h-4 text-red-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">{counts.rejected}</div>
        </button>
      </div>

      {/* Compose form */}
      {showCompose && (
        <form
          onSubmit={handleCompose}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 max-w-[680px]"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Draft New Notification</h2>
              <p className="text-[11.5px] text-slate-500">
                Drafts are saved to Pending Approval and only sent after you confirm.
              </p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as NotificationType })}
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400"
              >
                <option value="announcement">Announcement</option>
                <option value="offer">Offer / Sale</option>
                <option value="order_update">Order Update</option>
                <option value="reward">Customer Reward</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Audience</label>
              <select
                value={form.audience}
                onChange={(e) =>
                  setForm({ ...form, audience: e.target.value as NotificationAudience })
                }
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400"
              >
                <option value="all">All Customers</option>
                <option value="customer">Specific Customer</option>
              </select>
            </div>
            {form.audience === 'customer' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Customer Name (optional)
                  </label>
                  <input
                    value={form.recipientName}
                    onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
                    placeholder="e.g. Karthik"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Customer Email
                  </label>
                  <input
                    type="email"
                    value={form.recipientEmail}
                    onChange={(e) => setForm({ ...form, recipientEmail: e.target.value })}
                    placeholder="customer@example.com"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Customer Phone (if no email)
                  </label>
                  <input
                    value={form.recipientPhone}
                    onChange={(e) => setForm({ ...form, recipientPhone: e.target.value })}
                    placeholder="+91 9XXXXXXXXX"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400"
                  />
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                maxLength={120}
                placeholder="e.g. Weekend Flash Sale — 15% Off Shirts"
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Message</label>
              <textarea
                rows={3}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                maxLength={800}
                placeholder="Write the exact message customers will see after approval…"
                className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCompose(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5" />
              {submitting ? 'Queuing…' : 'Save to Approval Queue'}
            </button>
          </div>
        </form>
      )}

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['pending', 'approved', 'rejected', 'all'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              filter === tab
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300'
            }`}
          >
            {tab === 'all'
              ? `All (${items.length})`
              : tab === 'pending'
                ? `Pending (${counts.pending})`
                : tab === 'approved'
                  ? `Sent (${counts.approved})`
                  : `Rejected (${counts.rejected})`}
          </button>
        ))}
      </div>

      {/* Queue list */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          Loading notification queue…
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <Bell className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <div className="text-sm font-semibold text-slate-700">
            {filter === 'pending'
              ? 'No notifications waiting for approval'
              : `No ${filter === 'all' ? '' : filter + ' '}notifications yet`}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Order updates, loyalty rewards, and drafts appear here for your confirmation before reaching customers.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const meta = TYPE_META[item.type] || TYPE_META.announcement
            const TypeIcon = meta.Icon
            const rewardMeta = item.metadata?.reward as
              | { code?: string; value?: number; maxDiscount?: number; minOrder?: number }
              | undefined
            const busy = busyId === item.id
            const emailSummary = describeEmailDelivery(item.delivery?.email)
            const canResend =
              item.status === 'approved' &&
              item.audience !== 'all' &&
              Boolean(item.recipientEmail) &&
              !isEmailSent(item.delivery)
            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${meta.pill}`}>
                      <TypeIcon className="w-3 h-3" /> {meta.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                        item.status === 'pending'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : item.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-600 border-red-200'
                      }`}
                    >
                      {item.status === 'pending'
                        ? 'Awaiting Approval'
                        : item.status === 'approved'
                          ? 'Approved'
                          : 'Rejected'}
                    </span>
                    {item.status === 'approved' && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                          DELIVERY_BADGE_STYLES[emailSummary.tone] || DELIVERY_BADGE_STYLES.slate
                        }`}
                      >
                        <Mail className="w-3 h-3" /> {emailSummary.label}
                      </span>
                    )}
                    {item.orderCode && (
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-mono font-semibold text-slate-600">
                        {item.orderCode}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Users className="w-3 h-3" />
                      {item.audience === 'all'
                        ? 'All Customers'
                        : item.recipientName || item.recipientEmail || item.recipientPhone || 'Customer'}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                    <p className="text-[12.5px] text-slate-600 mt-0.5 leading-relaxed">{item.message}</p>
                  </div>
                  {rewardMeta?.code && (
                    <div className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px]">
                      <span className="font-mono font-bold text-amber-800">{rewardMeta.code}</span>
                      <span className="text-amber-700">
                        {rewardMeta.value}% OFF
                        {rewardMeta.maxDiscount ? ` (max ₹${rewardMeta.maxDiscount})` : ''}
                        {rewardMeta.minOrder ? ` · min ₹${rewardMeta.minOrder}` : ''}
                      </span>
                    </div>
                  )}
                  <div className="text-[11px] text-slate-400">
                    Queued {formatDateTime(item.createdAt)}
                    {item.reviewedAt
                      ? ` · Reviewed ${formatDateTime(item.reviewedAt)}${item.reviewedBy ? ` by ${item.reviewedBy}` : ''}`
                      : ''}
                    {item.sentAt ? ` · Emailed ${formatDateTime(item.sentAt)}` : ''}
                  </div>
                  {item.status === 'approved' && emailSummary.detail && (
                    <div className="text-[11px] text-slate-500 leading-relaxed">{emailSummary.detail}</div>
                  )}
                </div>
                <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                  {item.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleApprove(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve &amp; Send
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReject(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 px-3.5 py-2 text-xs font-semibold text-amber-700 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {canResend && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResend(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-600 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Resend Email
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(item)}
                    aria-label="Delete notification"
                    title="Delete"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-red-50 hover:border-red-200 hover:text-red-600 px-3 py-1.5 text-[11px] font-medium text-slate-500 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
