import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { fetchAuthorizedBlobUrl } from '../lib/api';

interface ReceiptPreviewModalProps {
  paymentId: number | null;
  authMode: 'user' | 'admin';
  onClose: () => void;
}

export function ReceiptPreviewModal({
  paymentId,
  authMode,
  onClose,
}: ReceiptPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!paymentId) return;
    let cancelled = false;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setBlobUrl(null);

    fetchAuthorizedBlobUrl(`/api/payments/${paymentId}/receipt`, authMode)
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        createdUrl = res.blobUrl;
        setBlobUrl(res.blobUrl);
        setMimeType(res.mimeType);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load receipt.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [paymentId, authMode]);

  if (!paymentId) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E5E2DC] rounded-lg max-w-2xl w-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E2DC] flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-[#1C1917]">
            Payment Receipt #{paymentId}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
            aria-label="Close receipt modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-[#FAF9F6] max-h-[75vh] overflow-auto flex items-center justify-center min-h-[260px]">
          {loading && <p className="text-sm text-[#57534E]">Loading receipt file...</p>}
          {error && <p className="text-sm text-[#991B1B]">{error}</p>}
          {!loading && !error && blobUrl && (
            mimeType === 'application/pdf' ? (
              <iframe
                src={blobUrl}
                title={`Receipt ${paymentId}`}
                className="w-full h-[60vh] border border-[#E5E2DC] rounded"
              />
            ) : (
              <img
                src={blobUrl}
                alt={`Payment receipt ${paymentId}`}
                className="max-h-[65vh] w-auto object-contain rounded border border-[#E5E2DC] bg-white"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
