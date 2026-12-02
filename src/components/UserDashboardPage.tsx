import { useState } from 'react';
import { LogOut } from 'lucide-react';
import type { PublicSettings, UserDashboardData } from '../types';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';

interface UserDashboardPageProps {
  dashboard: UserDashboardData | null;
  settings: PublicSettings;
  loading: boolean;
  onRenewOrSubscribe: () => void;
  onBrowseBooks: () => void;
  onSelectBook: (bookId: number) => void;
  onLogout: () => void;
}

export function UserDashboardPage({
  dashboard,
  settings,
  loading,
  onRenewOrSubscribe,
  onBrowseBooks,
  onSelectBook,
  onLogout,
}: UserDashboardPageProps) {
  const [previewReceiptId, setPreviewReceiptId] = useState<number | null>(null);

  if (loading && !dashboard) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-14">
        <div className="h-48 bg-white border border-[#E5E2DC] rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!dashboard) {
    return null;
  }

  const {
    user,
    subscription,
    latestSubscription,
    latestPayment,
    payments,
    expiringSoon,
    daysRemaining,
    availableDownloads,
    downloads,
  } = dashboard;

  const isExpired = !subscription && latestSubscription?.status === 'expired';
  const isPending = !subscription && latestPayment?.status === 'pending';
  const isRejected = !subscription && latestPayment?.status === 'rejected';

  const statusLabel = subscription
    ? 'Active'
    : isPending
    ? 'Pending Verification'
    : isRejected
    ? 'Payment Rejected'
    : isExpired
    ? 'Expired'
    : 'Inactive';

  const statusTone = subscription
    ? 'text-[#065F46]'
    : isPending
    ? 'text-[#92400E]'
    : isRejected || isExpired
    ? 'text-[#991B1B]'
    : 'text-[#57534E]';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="pb-6 border-b border-[#E5E2DC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F5132] mb-1">Member Dashboard</p>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917]">
            {user.fullName}
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            {user.email}
            {user.mobileNumber ? ` · ${user.mobileNumber}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border border-[#D6D3CD] bg-white text-[#1C1917] hover:bg-[#FAF9F6] self-start sm:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {/* Expiry Reminder & Expired Notifications */}
      {subscription && expiringSoon && (
        <div className="mt-6 p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#92400E]">
          <span>
            Reminder: Your Monthly Membership expires in{' '}
            <strong className="font-mono-tabular">{daysRemaining}</strong> day
            {daysRemaining === 1 ? '' : 's'} (
            {new Date(subscription.expiresAt).toLocaleDateString()}).
          </span>
        </div>
      )}

      {isExpired && (
        <div className="mt-6 p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#991B1B]">
          <span>
            Your monthly subscription expired on{' '}
            {new Date(latestSubscription!.expiresAt).toLocaleDateString()}. Renew for Rs.{' '}
            {settings.subscriptionFeePkr} to restore PDF downloads.
          </span>
          <button
            type="button"
            onClick={onRenewOrSubscribe}
            className="px-4 py-2 text-xs font-medium rounded-md bg-[#991B1B] text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Renew Subscription
          </button>
        </div>
      )}

      {isRejected && (
        <div className="mt-6 p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#991B1B]">
          <div>
            <p className="font-medium">Your recent payment submission was rejected.</p>
            {latestPayment?.adminRemarks && (
              <p className="mt-0.5 text-xs">Administrator Remarks: {latestPayment.adminRemarks}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onRenewOrSubscribe}
            className="px-4 py-2 text-xs font-medium rounded-md bg-[#991B1B] text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Submit New Payment
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
          <p className="text-xs text-[#57534E]">Subscription Status</p>
          <p className={`mt-1.5 text-lg font-semibold ${statusTone}`}>{statusLabel}</p>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
          <p className="text-xs text-[#57534E]">Expiry Date</p>
          <p className="mt-1.5 text-lg font-semibold font-mono-tabular text-[#1C1917]">
            {subscription
              ? new Date(subscription.expiresAt).toLocaleDateString()
              : latestSubscription
              ? new Date(latestSubscription.expiresAt).toLocaleDateString()
              : '—'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
          <p className="text-xs text-[#57534E]">Latest Payment Status</p>
          <p className="mt-1.5 text-lg font-semibold capitalize text-[#1C1917]">
            {latestPayment ? latestPayment.status : 'No Payments'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
          <p className="text-xs text-[#57534E]">Available PDF Books</p>
          <p className="mt-1.5 text-lg font-semibold font-mono-tabular text-[#1C1917]">
            {availableDownloads}
          </p>
        </div>
      </div>

      {/* Action Bar when not active and not pending */}
      {!subscription && !isPending && (
        <div className="mt-8 p-6 bg-white border border-[#E5E2DC] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              {isExpired ? 'Renew Your Monthly Membership' : 'Activate Monthly Membership'}
            </h2>
            <p className="mt-1 text-sm text-[#57534E]">
              Unlock all published PDF editions for {settings.subscriptionDurationDays} days at Rs.{' '}
              {settings.subscriptionFeePkr}.
            </p>
          </div>
          <button
            type="button"
            onClick={onRenewOrSubscribe}
            className="px-5 py-2.5 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExpired ? 'Renew Subscription' : 'Pay Rs. ' + settings.subscriptionFeePkr}
          </button>
        </div>
      )}

      {/* Personal Information & Payment History */}
      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 bg-white border border-[#E5E2DC] rounded-lg p-6">
          <h2 className="font-display text-lg font-semibold text-[#1C1917] mb-4">
            Personal Information
          </h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Full Name</dt>
              <dd className="font-medium text-[#1C1917]">{user.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Email Address</dt>
              <dd className="font-medium text-[#1C1917] break-all">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Mobile Number</dt>
              <dd className="font-mono-tabular font-medium text-[#1C1917]">
                {user.mobileNumber || 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Member Since</dt>
              <dd className="font-mono-tabular font-medium text-[#1C1917]">
                {new Date(user.createdAt).toLocaleDateString()}
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-8 bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E2DC] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#1C1917]">
              Payment History
            </h2>
          </div>
          {payments.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#57534E]">
              No payment submissions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Method</th>
                    <th className="py-3 px-4 font-medium">Reference</th>
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium text-right">Amount</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DC]">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-medium text-[#1C1917]">{p.paymentMethod}</td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#57534E]">
                        {p.transactionRef}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#57534E]">
                        {p.paymentDate}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-right text-[#1C1917]">
                        Rs. {p.amountPkr}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-medium capitalize ${
                            p.status === 'approved'
                              ? 'text-[#065F46]'
                              : p.status === 'rejected'
                              ? 'text-[#991B1B]'
                              : 'text-[#92400E]'
                          }`}
                        >
                          {p.status}
                        </span>
                        {p.adminRemarks && (
                          <p className="text-xs text-[#57534E] mt-0.5">{p.adminRemarks}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewReceiptId(p.id)}
                          className="text-xs font-medium text-[#0F5132] hover:underline cursor-pointer"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Download History */}
      <div className="mt-8 bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E2DC] flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#1C1917]">
            Download History
          </h2>
          <button
            type="button"
            onClick={onBrowseBooks}
            className="text-xs font-medium text-[#0F5132] hover:underline cursor-pointer"
          >
            Browse Catalogue
          </button>
        </div>

        {downloads.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#57534E]">
            You have not downloaded any PDF books yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                <tr>
                  <th className="py-3 px-5 font-medium">Book Title</th>
                  <th className="py-3 px-5 font-medium">Author</th>
                  <th className="py-3 px-5 font-medium text-right">Downloaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {downloads.map((d) => (
                  <tr key={d.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-5 font-medium text-[#1C1917]">
                      <button
                        type="button"
                        onClick={() => onSelectBook(d.bookId)}
                        className="hover:text-[#0F5132] hover:underline text-left cursor-pointer"
                      >
                        {d.bookTitle}
                      </button>
                    </td>
                    <td className="py-3 px-5 text-[#57534E]">{d.bookAuthor}</td>
                    <td className="py-3 px-5 font-mono-tabular text-xs text-right text-[#57534E]">
                      {new Date(d.downloadedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ReceiptPreviewModal
        paymentId={previewReceiptId}
        authMode="user"
        onClose={() => setPreviewReceiptId(null)}
      />
    </div>
  );
}
