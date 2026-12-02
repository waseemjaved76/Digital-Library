import { useState } from 'react';
import { ArrowLeft, Download, Lock } from 'lucide-react';
import { apiRequest, ApiError, resolveUserAuthToken } from '../lib/api';
import type { Book, PublicSettings, UserDashboardData, UserProfile } from '../types';
import { BookCoverArt } from './BookCoverArt';

interface BookDetailsPageProps {
  book: Book | null;
  user: UserProfile | null;
  dashboard: UserDashboardData | null;
  settings: PublicSettings;
  onBack: () => void;
  onRequireLogin: () => void;
  onRequireSubscription: () => void;
  onDownloadCompleted: () => void;
}

export function BookDetailsPage({
  book,
  user,
  dashboard,
  settings,
  onBack,
  onRequireLogin,
  onRequireSubscription,
  onDownloadCompleted,
}: BookDetailsPageProps) {
  const [downloading, setDownloading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  if (!book) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-semibold text-[#1C1917]">Book not found</h2>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 text-sm font-medium rounded-md bg-[#0F5132] text-white cursor-pointer"
        >
          Back to Catalogue
        </button>
      </div>
    );
  }

  const hasActiveSubscription = Boolean(dashboard?.subscription);
  const latestPayment = dashboard?.latestPayment ?? null;
  const isPendingPayment = !hasActiveSubscription && latestPayment?.status === 'pending';
  const isRejectedPayment = !hasActiveSubscription && latestPayment?.status === 'rejected';

  const handleDownloadClick = async () => {
    setStatusError(null);
    setStatusNotice(null);

    if (!user) {
      onRequireLogin();
      return;
    }

    const token = await resolveUserAuthToken();
    if (!token) {
      onRequireLogin();
      return;
    }

    setDownloading(true);
    try {
      const data = await apiRequest<{ downloadUrl: string }>(
        `/api/books/${book.id}/download-link`,
        {
          method: 'POST',
          authMode: 'user',
        }
      );

      // Trigger authenticated PDF file download
      const link = document.createElement('a');
      link.href = data.downloadUrl;
      link.download = book.pdfOriginalName || `${book.title}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setStatusNotice('Your protected PDF download has started.');
      onDownloadCompleted();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireLogin();
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        if (err.code === 'SUBSCRIPTION_REQUIRED' || err.code === 'SUBSCRIPTION_EXPIRED') {
          onRequireSubscription();
          return;
        }
        setStatusError(err.message);
      } else {
        setStatusError(err instanceof Error ? err.message : 'Unable to start PDF download.');
      }
    } finally {
      setDownloading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return 'Protected PDF';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917] mb-8 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalogue
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Sticky Book Cover Left */}
        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <BookCoverArt
            title={book.title}
            author={book.author}
            categoryName={book.categoryName}
            coverImageUrl={book.coverImageUrl}
            coverPalette={book.coverPalette}
            className="rounded-lg shadow-sm"
          />
          {book.isSample && (
            <p className="mt-3 text-xs text-[#57534E] text-center">
              Catalogued Demonstration Sample Edition
            </p>
          )}
        </div>

        {/* Bibliographic Details & Download Module Right */}
        <div className="lg:col-span-8">
          <div className="flex items-center gap-2 text-xs font-medium text-[#0F5132] mb-2">
            <span>{book.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#57534E]">{book.language}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#57534E] font-mono-tabular">{book.publicationYear}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917] leading-tight">
            {book.title}
          </h1>
          <p className="mt-2 text-lg text-[#57534E]">By {book.author}</p>

          {/* Bibliographic Specification Grid */}
          <dl className="mt-8 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 py-6 border-y border-[#E5E2DC] text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Publisher</dt>
              <dd className="mt-1 font-medium text-[#1C1917]">{book.publisher}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Publication Year</dt>
              <dd className="mt-1 font-mono-tabular font-medium text-[#1C1917]">
                {book.publicationYear}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Category</dt>
              <dd className="mt-1 font-medium text-[#1C1917]">{book.categoryName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Language</dt>
              <dd className="mt-1 font-medium text-[#1C1917]">{book.language}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Length</dt>
              <dd className="mt-1 font-mono-tabular font-medium text-[#1C1917]">
                {book.pages} pages
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Edition Format</dt>
              <dd className="mt-1 font-mono-tabular font-medium text-[#1C1917]">
                PDF · {formatFileSize(book.pdfSizeBytes)}
              </dd>
            </div>
          </dl>

          {/* Book Description */}
          <div className="mt-8">
            <h2 className="font-display text-xl font-semibold text-[#1C1917] mb-3">
              About This Edition
            </h2>
            <p className="text-base text-[#292524] leading-relaxed whitespace-pre-line">
              {book.fullDescription}
            </p>
          </div>

          {/* Contiguous Protected PDF Download Module */}
          <div className="mt-10 p-6 sm:p-7 bg-white border border-[#E5E2DC] rounded-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1C1917]">
                  Protected PDF Download
                </h3>
                <p className="mt-1 text-sm text-[#57534E]">
                  {hasActiveSubscription
                    ? `Active Monthly Membership verified (expires ${new Date(
                        dashboard!.subscription!.expiresAt
                      ).toLocaleDateString()}).`
                    : `Requires an active Monthly Membership (Rs. ${settings.subscriptionFeePkr} / ${settings.subscriptionDurationDays} days).`}
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadClick}
                disabled={downloading}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {hasActiveSubscription ? (
                  <Download className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                {downloading ? 'Verifying Membership...' : 'Download PDF'}
              </button>
            </div>

            {isPendingPayment && (
              <div className="mt-4 p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-md text-sm text-[#92400E]">
                Your payment submission (Ref:{' '}
                <span className="font-mono-tabular font-medium">
                  {latestPayment?.transactionRef}
                </span>
                ) is currently pending administrator verification. Downloads unlock automatically once approved.
              </div>
            )}

            {isRejectedPayment && (
              <div className="mt-4 p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-medium">Previous payment was rejected</p>
                  {latestPayment?.adminRemarks && (
                    <p className="mt-0.5 text-xs">Remarks: {latestPayment.adminRemarks}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onRequireSubscription}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-[#991B1B] text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Submit New Payment
                </button>
              </div>
            )}

            {statusError && (
              <div className="mt-4 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B]">
                {statusError}
              </div>
            )}

            {statusNotice && (
              <div className="mt-4 p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-md text-sm text-[#065F46]">
                {statusNotice}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
