/**
 * Contact page — inquiry form + store details.
 */
import { useState } from 'react'
import { submitContact } from '@/lib/api'
import { Phone, Instagram, MapPin } from 'lucide-react'

export default function Contact() {
  const [form, setForm] = useState({ name: '', phone: '', email: '', message: '' })
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    setSubmitting(true)
    try {
      const res = await submitContact(form)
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
      <h1 className="bebas text-[36px] tracking-wide">CONTACT & VISIT</h1>
      <div className="grid md:grid-cols-2 gap-6 mt-6">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-6 rounded-lg">
          <h3 className="text-sm font-semibold mb-4">SEND A MESSAGE</h3>
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Your Name"
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
            />
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Mobile / WhatsApp"
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
            />
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Email (optional)"
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
            />
            <textarea
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Inquiry"
              rows={4}
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
            />
            {feedback && (
              <div className={`text-xs px-3 py-2 border rounded ${feedback.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                {feedback.text}
              </div>
            )}
            <button onClick={handleSubmit} disabled={submitting} className="w-full bg-[#C6A66B] text-black py-3 text-sm font-semibold hover:bg-[#E4C284] disabled:opacity-50">
              {submitting ? 'Sending...' : 'Send Inquiry'}
            </button>
          </form>
        </div>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-6 rounded-lg">
            <h3 className="text-sm font-semibold mb-3">STORE DETAILS</h3>
            <div className="text-sm text-[#A1A1A1] leading-relaxed">
              First Look Menswear, Sendurai, Tamil Nadu, India<br />
              Phone: +91 XXXXX XXXXX · Hours: To Be Updated
            </div>
            <div className="flex gap-2 mt-4">
              <a href="https://wa.me/91XXXXXXXXXX" className="flex items-center gap-1.5 bg-[#25D366] text-white px-3 py-1.5 text-xs rounded">
                <Phone className="w-3 h-3" /> WhatsApp Store
              </a>
              <a href="https://instagram.com/firstlookmenswear" className="flex items-center gap-1.5 bg-[#1C1C1C] border border-[#292929] px-3 py-1.5 text-xs rounded">
                <Instagram className="w-3 h-3" /> Instagram
              </a>
            </div>
          </div>
          <div className="bg-[#141414] border border-[#1C1C1C] h-[220px] flex flex-col items-center justify-center text-center p-6 rounded-lg">
            <MapPin className="w-8 h-8 text-[#C6A66B] mb-2" />
            <div className="text-xs tracking-[0.15em] text-[#A1A1A1]">SENDURAI MAP EMBED PLACEHOLDER</div>
            <div className="text-xs text-[#A1A1A1] mt-1">Google Maps iframe placeholder for store coordinates.</div>
            <div className="text-[11px] text-[#C6A66B] mt-2">11.2°N, 79.1°E · Ariyalur District</div>
          </div>
        </div>
      </div>
    </section>
  )
}
