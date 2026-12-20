/**
 * Contact page — inquiry form + store details.
 */
import { useState } from 'react'
import { submitContact } from '@/lib/api'
import { useStoreContact } from '@/hooks/useStoreContact'
import { Phone, Mail, MapPin, Clock, Send, MessageSquare } from 'lucide-react'

export default function Contact() {
  const { contact } = useStoreContact()
  const [form, setForm] = useState({ name: '', phone: '', email: '', message: '' })
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const fieldBase =
    'w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10'

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)
    setSubmitting(true)
    try {
      const res = await submitContact({
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        message: form.message.trim()
      })
      setFeedback({ ok: true, text: res.message })
      setForm({ name: '', phone: '', email: '', message: '' })
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Failed to send inquiry' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="max-w-[1100px] mx-auto px-4 md:px-6 py-8">
      <div className="mb-6">
        <div className="text-[11px] tracking-[0.14em] text-rose-600 font-bold uppercase">Sendurai · Tamil Nadu</div>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight text-slate-900 mt-1">
          Contact &amp; Visit
        </h1>
        <p className="text-sm text-slate-500 mt-1.5">
          Questions about sizing, orders or returns? Send us a message and the store team will respond.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl">
          <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-rose-600" /> Send a Message
          </h3>
          <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="contact-name" className="sr-only">
              Your name
            </label>
            <input
              id="contact-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Your Name"
              required
              autoComplete="name"
              className={fieldBase}
            />
            <label htmlFor="contact-phone" className="sr-only">
              Mobile or WhatsApp number
            </label>
            <input
              id="contact-phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Mobile / WhatsApp"
              required
              minLength={5}
              autoComplete="tel"
              inputMode="tel"
              className={fieldBase}
            />
            <label htmlFor="contact-email" className="sr-only">
              Email address (optional)
            </label>
            <input
              id="contact-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Email (optional)"
              autoComplete="email"
              className={fieldBase}
            />
            <label htmlFor="contact-message" className="sr-only">
              Inquiry message
            </label>
            <textarea
              id="contact-message"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="How can we help?"
              required
              minLength={5}
              rows={4}
              className={fieldBase}
            />
            {feedback && (
              <div
                role={feedback.ok ? 'status' : 'alert'}
                className={`text-xs px-3.5 py-2.5 border rounded-xl ${
                  feedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {feedback.text}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 bg-rose-600 text-white py-3 rounded-xl text-sm font-bold hover:bg-rose-700 disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Sending…' : 'Send Inquiry'}
            </button>
          </form>
        </div>
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl">
            <h3 className="text-sm font-bold text-slate-900 mb-4">Store Details</h3>
            <div className="text-sm text-slate-600 leading-relaxed space-y-3">
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </span>
                <span>
                  <strong className="text-slate-900">First Look Menswear</strong>
                  <br />
                  Main Bazaar Road, Sendurai
                  <br />
                  Ariyalur District, Tamil Nadu 621714
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </span>
                <span>
                  {contact.mobile ? (
                    <>
                      Phone &amp; WhatsApp:{' '}
                      <a
                        href={`tel:${contact.mobile.replace(/[^+0-9]/g, '')}`}
                        className="font-semibold text-slate-900 hover:text-rose-600 transition-colors"
                      >
                        {contact.mobile}
                      </a>
                    </>
                  ) : (
                    'Phone & WhatsApp: use the inquiry form and the store team will respond.'
                  )}
                </span>
              </div>
              {contact.email && (
                <div className="flex items-start gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </span>
                  <span>
                    Email:{' '}
                    <a
                      href={`mailto:${contact.email}`}
                      className="font-semibold text-slate-900 hover:text-rose-600 transition-colors break-all"
                    >
                      {contact.email}
                    </a>
                  </span>
                </div>
              )}
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <span>Store hours are being finalised — inquiries are answered during business hours.</span>
              </div>
            </div>
          </div>
          <div className="bg-gradient-to-br from-[#0f172a] to-[#1e293b] text-white p-5 sm:p-6 rounded-2xl">
            <div className="text-[11px] tracking-[0.14em] text-rose-300 font-bold uppercase">Location</div>
            <div className="text-base font-bold mt-1.5">Sendurai, Ariyalur District, Tamil Nadu</div>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              An interactive map will be added once the store&apos;s exact map link is confirmed. In the
              meantime, use the inquiry form for directions or visit support.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
