/**
 * Contact page — inquiry form + store details.
 */
import { useState } from 'react'
import { submitContact } from '@/lib/api'
import { Phone, MapPin, Clock } from 'lucide-react'

export default function Contact() {
  const [form, setForm] = useState({ name: '', phone: '', email: '', message: '' })
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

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
      <div className="text-[11px] tracking-[0.2em] text-[#C6A66B] mb-2">SENDURAI · TAMIL NADU</div>
      <h1 className="bebas text-[36px] tracking-wide">CONTACT &amp; VISIT</h1>
      <div className="grid md:grid-cols-2 gap-6 mt-6">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-6 rounded-lg">
          <h3 className="text-sm font-semibold mb-4">SEND A MESSAGE</h3>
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
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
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
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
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
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
            />
            <label htmlFor="contact-message" className="sr-only">
              Inquiry message
            </label>
            <textarea
              id="contact-message"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Inquiry"
              required
              minLength={5}
              rows={4}
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
            />
            {feedback && (
              <div
                role={feedback.ok ? 'status' : 'alert'}
                className={`text-xs px-3 py-2 border rounded ${feedback.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}
              >
                {feedback.text}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#C6A66B] text-black py-3 text-sm font-semibold hover:bg-[#E4C284] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Sending...' : 'Send Inquiry'}
            </button>
          </form>
        </div>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-6 rounded-lg">
            <h3 className="text-sm font-semibold mb-3">STORE DETAILS</h3>
            <div className="text-sm text-[#A1A1A1] leading-relaxed space-y-2">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[#C6A66B]" />
                <span>
                  First Look Menswear
                  <br />
                  Main Bazaar Road, Sendurai
                  <br />
                  Ariyalur District, Tamil Nadu 621714
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Phone className="w-4 h-4 mt-0.5 shrink-0 text-[#C6A66B]" />
                <span>Phone &amp; WhatsApp: use the inquiry form and the store team will respond.</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 mt-0.5 shrink-0 text-[#C6A66B]" />
                <span>Store hours are being finalised — inquiries are answered during business hours.</span>
              </div>
            </div>
          </div>
          <div className="bg-[#141414] border border-[#1C1C1C] p-6 rounded-lg">
            <div className="text-xs tracking-[0.15em] text-[#A1A1A1]">LOCATION</div>
            <div className="text-sm mt-2">Sendurai, Ariyalur District, Tamil Nadu</div>
            <p className="text-xs text-[#A1A1A1] mt-2 leading-relaxed">
              An interactive map will be added once the store's exact map link is confirmed. In the
              meantime, use the inquiry form above for directions or visit support.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
