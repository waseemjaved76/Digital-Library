import { useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import type { PublicSettings } from '../types';

interface ContactPageProps {
  settings: PublicSettings;
}

export function ContactPage({ settings }: ContactPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: { name, email, subject, message },
      });
      setSuccess(res.message);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="pb-8 border-b border-[#E5E2DC]">
        <p className="text-xs font-medium text-[#0F5132] mb-1">Member Support</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917]">
          Contact Us
        </h1>
        <p className="mt-2 text-sm text-[#57534E]">
          Questions about payment verification, book requests, or membership renewals? Send us a note.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 bg-white border border-[#E5E2DC] rounded-lg p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-[#1C1917]">
            Library Help Desk
          </h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Support Email</dt>
              <dd className="font-medium text-[#1C1917] mt-0.5">
                {settings.supportEmail || 'Configured in Admin Website Settings'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">WhatsApp Support</dt>
              <dd className="font-mono-tabular font-medium text-[#1C1917] mt-0.5">
                {settings.supportWhatsapp || 'Configured in Admin Website Settings'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Verification Hours</dt>
              <dd className="text-[#57534E] mt-0.5">
                Daily payment verification for JazzCash, Easypaisa, and Bank Transfers.
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E5E2DC] rounded-lg p-6 sm:p-8">
          {success && (
            <div className="mb-5 p-4 bg-[#ECFDF5] border border-[#A7F3D0] rounded-md text-sm text-[#065F46]">
              {success}
            </div>
          )}
          {error && (
            <div className="mb-5 p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                Subject
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Payment verification inquiry"
                className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                Message
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full p-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
