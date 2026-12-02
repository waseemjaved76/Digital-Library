import { useState, type FormEvent } from 'react';
import { Check, Copy, Upload } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { PublicSettings, UserDashboardData, UserProfile } from '../types';

interface SubscriptionPaymentPageProps {
  settings: PublicSettings;
  user: UserProfile | null;
  dashboard: UserDashboardData | null;
  onRequireLogin: () => void;
  onPaymentSubmitted: () => void;
  onOpenDashboard: () => void;
}

export function SubscriptionPaymentPage({
  settings,
  user,
  dashboard,
  onRequireLogin,
  onPaymentSubmitted,
  onOpenDashboard,
}: SubscriptionPaymentPageProps) {
  const [selectedMethod, setSelectedMethod] = useState<'JazzCash' | 'Easypaisa' | 'Bank Transfer'>(
    'JazzCash'
  );
  const [transactionRef, setTransactionRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountPkr, setAmountPkr] = useState(String(settings.subscriptionFeePkr));
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const hasActive = Boolean(dashboard?.subscription);
  const hasPending = !hasActive && dashboard?.latestPayment?.status === 'pending';

  const copyValue = (key: string, val: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!user) {
      onRequireLogin();
      return;
    }

    if (!receiptFile) {
      setError('Please upload a screenshot or PDF of your payment receipt.');
      return;
    }

    const formData = new FormData();
    formData.append('paymentMethod', selectedMethod);
    formData.append('transactionRef', transactionRef.trim());
    formData.append('paymentDate', paymentDate);
    formData.append('amountPkr', amountPkr);
    formData.append('receipt', receiptFile);

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/payments', {
        method: 'POST',
        formData,
        authMode: 'user',
      });
      setSuccessMessage(res.message);
      setTransactionRef('');
      setReceiptFile(null);
      onPaymentSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderAccountDetails = () => {
    if (selectedMethod === 'JazzCash') {
      const configured = Boolean(settings.jazzcashNumber || settings.jazzcashTitle);
      return configured ? (
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#57534E]">Account Title</dt>
            <dd className="font-medium text-[#1C1917]">{settings.jazzcashTitle || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#57534E]">JazzCash Mobile Number</dt>
            <dd className="flex items-center gap-2 font-mono-tabular font-medium text-[#1C1917]">
              {settings.jazzcashNumber || '—'}
              {settings.jazzcashNumber && (
                <button
                  type="button"
                  onClick={() => copyValue('jc', settings.jazzcashNumber)}
                  className="text-[#0F5132] hover:opacity-80 cursor-pointer"
                  aria-label="Copy JazzCash number"
                >
                  {copiedKey === 'jc' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-[#57534E]">
          JazzCash receiving account details have not been configured by the administrator yet. Please configure them under Admin Dashboard → Website Settings.
        </p>
      );
    }

    if (selectedMethod === 'Easypaisa') {
      const configured = Boolean(settings.easypaisaNumber || settings.easypaisaTitle);
      return configured ? (
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#57534E]">Account Title</dt>
            <dd className="font-medium text-[#1C1917]">{settings.easypaisaTitle || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#57534E]">Easypaisa Mobile Number</dt>
            <dd className="flex items-center gap-2 font-mono-tabular font-medium text-[#1C1917]">
              {settings.easypaisaNumber || '—'}
              {settings.easypaisaNumber && (
                <button
                  type="button"
                  onClick={() => copyValue('ep', settings.easypaisaNumber)}
                  className="text-[#0F5132] hover:opacity-80 cursor-pointer"
                  aria-label="Copy Easypaisa number"
                >
                  {copiedKey === 'ep' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-[#57534E]">
          Easypaisa receiving account details have not been configured by the administrator yet. Please configure them under Admin Dashboard → Website Settings.
        </p>
      );
    }

    const bankConfigured = Boolean(
      settings.bankName || settings.bankAccountNumber || settings.bankIban
    );
    return bankConfigured ? (
      <dl className="space-y-3 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#57534E]">Bank Name</dt>
          <dd className="font-medium text-[#1C1917]">{settings.bankName || '—'}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#57534E]">Account Title</dt>
          <dd className="font-medium text-[#1C1917]">{settings.bankAccountTitle || '—'}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#57534E]">Account Number</dt>
          <dd className="flex items-center gap-2 font-mono-tabular font-medium text-[#1C1917]">
            {settings.bankAccountNumber || '—'}
            {settings.bankAccountNumber && (
              <button
                type="button"
                onClick={() => copyValue('bn', settings.bankAccountNumber)}
                className="text-[#0F5132] hover:opacity-80 cursor-pointer"
                aria-label="Copy bank account number"
              >
                {copiedKey === 'bn' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            )}
          </dd>
        </div>
        {settings.bankIban && (
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#57534E]">IBAN</dt>
            <dd className="flex items-center gap-2 font-mono-tabular font-medium text-[#1C1917]">
              {settings.bankIban}
              <button
                type="button"
                onClick={() => copyValue('iban', settings.bankIban)}
                className="text-[#0F5132] hover:opacity-80 cursor-pointer"
                aria-label="Copy IBAN"
              >
                {copiedKey === 'iban' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </dd>
          </div>
        )}
      </dl>
    ) : (
      <p className="text-sm text-[#57534E]">
        Bank transfer details have not been configured by the administrator yet. Please configure them under Admin Dashboard → Website Settings.
      </p>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="pb-8 border-b border-[#E5E2DC]">
        <p className="text-xs font-medium text-[#0F5132] mb-1">Subscription &amp; Billing</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917]">
          Monthly Membership
        </h1>
        <p className="mt-2 text-sm text-[#57534E]">
          Pay Rs. {settings.subscriptionFeePkr} using JazzCash, Easypaisa, or Bank Transfer and upload your receipt for manual administrator verification.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Plan Details & Receiving Account Info */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E5E2DC] rounded-lg p-6">
            <p className="text-xs font-medium text-[#0F5132]">Monthly Membership</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-display text-3xl font-semibold text-[#1C1917] font-mono-tabular">
                Rs. {settings.subscriptionFeePkr}
              </span>
              <span className="text-sm text-[#57534E]">
                / {settings.subscriptionDurationDays} days
              </span>
            </div>

            <ul className="mt-5 pt-5 border-t border-[#E5E2DC] space-y-2.5 text-sm text-[#292524]">
              <li>· Duration: {settings.subscriptionDurationDays} days from approval</li>
              <li>· Access to all published PDF books</li>
              <li>· Multiple PDF downloads during active period</li>
              <li>· Manual verification before activation</li>
            </ul>
          </div>

          <div className="bg-white border border-[#E5E2DC] rounded-lg p-6">
            <h2 className="font-display text-lg font-semibold text-[#1C1917] mb-4">
              Administrator Payment Accounts
            </h2>

            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3F1EC] rounded-lg border border-[#E5E2DC] mb-5">
              {(['JazzCash', 'Easypaisa', 'Bank Transfer'] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setSelectedMethod(method)}
                  className={`py-2 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer truncate ${
                    selectedMethod === method
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>

            {renderAccountDetails()}
          </div>
        </div>

        {/* Right: Payment Proof Submission Form */}
        <div className="lg:col-span-7 bg-white border border-[#E5E2DC] rounded-lg p-6 sm:p-8">
          <h2 className="font-display text-xl font-semibold text-[#1C1917] mb-2">
            Submit Payment Details
          </h2>
          <p className="text-sm text-[#57534E] mb-6">
            Submitting your receipt notifies our administrator for verification. Subscriptions activate only after approval.
          </p>

          {!user && (
            <div className="mb-6 p-4 bg-[#FAF9F6] border border-[#E5E2DC] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-[#1C1917]">
                Please sign in or register before submitting a membership payment.
              </p>
              <button
                type="button"
                onClick={onRequireLogin}
                className="px-4 py-2 text-xs font-medium rounded-md bg-[#0F5132] text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Login / Register
              </button>
            </div>
          )}

          {hasActive && (
            <div className="mb-6 p-4 bg-[#ECFDF5] border border-[#A7F3D0] rounded-md text-sm text-[#065F46] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-medium">Your Monthly Membership is currently active.</p>
                <p className="text-xs mt-0.5">
                  Expires on{' '}
                  {new Date(dashboard!.subscription!.expiresAt).toLocaleDateString()}.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenDashboard}
                className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-[#0F5132] text-white whitespace-nowrap cursor-pointer"
              >
                View Dashboard
              </button>
            </div>
          )}

          {hasPending && (
            <div className="mb-6 p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-md text-sm text-[#92400E]">
              You already have a payment pending verification (Ref:{' '}
              <span className="font-mono-tabular font-medium">
                {dashboard?.latestPayment?.transactionRef}
              </span>
              ). Please allow administrator review before submitting another request.
            </div>
          )}

          {successMessage && (
            <div className="mb-6 p-4 bg-[#ECFDF5] border border-[#A7F3D0] rounded-md text-sm text-[#065F46]">
              {successMessage}
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Payment Method
                </label>
                <select
                  value={selectedMethod}
                  onChange={(e) =>
                    setSelectedMethod(
                      e.target.value as 'JazzCash' | 'Easypaisa' | 'Bank Transfer'
                    )
                  }
                  disabled={hasActive || hasPending}
                  className="w-full h-10 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                >
                  <option value="JazzCash">JazzCash</option>
                  <option value="Easypaisa">Easypaisa</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Amount Paid (PKR)
                </label>
                <input
                  type="number"
                  required
                  min={settings.subscriptionFeePkr}
                  value={amountPkr}
                  onChange={(e) => setAmountPkr(e.target.value)}
                  disabled={hasActive || hasPending}
                  className="w-full h-10 px-3.5 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Transaction ID / Reference Number
                </label>
                <input
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  disabled={hasActive || hasPending}
                  placeholder="e.g. TID-98431205"
                  className="w-full h-10 px-3.5 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  disabled={hasActive || hasPending}
                  className="w-full h-10 px-3.5 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                Screenshot of Payment Receipt (JPG, PNG, WEBP, or PDF, max 5MB)
              </label>
              <label className="flex items-center justify-between gap-3 px-4 py-3 bg-[#FAF9F6] border border-dashed border-[#C7C2B8] rounded-md cursor-pointer hover:border-[#0F5132]">
                <span className="text-sm text-[#57534E] truncate">
                  {receiptFile ? receiptFile.name : 'Choose receipt screenshot or PDF...'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5132] shrink-0">
                  <Upload className="w-4 h-4" />
                  Browse
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={hasActive || hasPending}
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={!user || submitting || hasActive || hasPending}
              className="w-full h-11 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting Payment Proof...' : 'Submit Payment for Verification'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
