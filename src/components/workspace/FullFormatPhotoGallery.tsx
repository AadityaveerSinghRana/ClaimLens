import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileImage,
  HelpCircle,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { ClaimPhotoAttachment, PhotoReviewStatus } from '../../types/claim';
import { formatFileSize, formatImageFormatLabel } from '../../utils/imageFiles';

interface FullFormatPhotoGalleryProps {
  photos: ClaimPhotoAttachment[];
  photoReviews?: Record<string, PhotoReviewStatus>;
  title?: string;
}

function getReviewStatusMeta(status: PhotoReviewStatus | undefined): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'verified':
      return { label: 'Verified by officer', textClass: 'text-[#8CC4A3]' };
    case 'unclear':
      return { label: 'Unclear / re-upload requested', textClass: 'text-[#EDA97E]' };
    case 'flagged':
      return { label: 'Flagged for closer review', textClass: 'text-[#F07167]' };
    default:
      return { label: 'Pending Round 1 check', textClass: 'text-[#A3A3A3]' };
  }
}

export const FullFormatPhotoGallery: React.FC<FullFormatPhotoGalleryProps> = ({
  photos,
  photoReviews = {},
  title = 'Attached Claim Photo Evidence (Full Format)',
}) => {
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<ClaimPhotoAttachment | null>(
    null,
  );

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxPhoto(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto]);

  if (!photos || photos.length === 0) return null;

  return (
    <>
      <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#FFFFFF]/12">
          <div className="min-w-0">
            <div className="text-[11px] font-sans uppercase tracking-[0.16em] text-[#A3A3A3]">
              {title}
            </div>
            <p className="mt-0.5 text-xs text-[#A3A3A3]">
              Displayed uncropped at full aspect ratio · {photos.length} attached{' '}
              {photos.length === 1 ? 'image' : 'images'}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {photos.map((photo, index) => {
            const formatLabel = formatImageFormatLabel(
              photo.mimeType,
              photo.extension,
            );
            const sizeLabel = formatFileSize(photo.sizeBytes);
            const dimsLabel =
              photo.width && photo.height
                ? `${photo.width} × ${photo.height} px`
                : null;
            const reviewStatus = photoReviews[photo.id] ?? 'unreviewed';
            const reviewMeta = getReviewStatusMeta(reviewStatus);
            const hasRenderableData = Boolean(photo.dataUrl) && !failedIds[photo.id];

            return (
              <figure
                key={photo.id}
                className="rounded-xl border border-[#FFFFFF]/14 bg-[#111111] overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#FFFFFF]/12 bg-[#161614]">
                  <div className="min-w-0 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-[#A3A3A3] tabular-nums">
                      0{index + 1}
                    </span>
                    <span className="font-semibold text-[#FFFFFF] truncate max-w-[260px]">
                      {photo.name}
                    </span>
                    <span aria-hidden="true" className="text-[#A3A3A3]/60">
                      ·
                    </span>
                    <span className="font-mono text-[#A3A3A3]">{formatLabel}</span>
                    {dimsLabel && (
                      <>
                        <span aria-hidden="true" className="text-[#A3A3A3]/60">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-[#A3A3A3]">
                          {dimsLabel}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#A3A3A3]/60">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-[#A3A3A3]">
                      {sizeLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${reviewMeta.textClass}`}
                    >
                      {reviewStatus === 'verified' && (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {reviewStatus === 'unclear' && (
                        <HelpCircle className="w-3.5 h-3.5" />
                      )}
                      {reviewStatus === 'flagged' && (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      <span>{reviewMeta.label}</span>
                    </span>

                    {hasRenderableData && (
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(photo)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#0B0B0B] px-2.5 py-1 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#080808] transition-colors"
                      >
                        <Maximize2 className="w-3 h-3" />
                        Full view
                      </button>
                    )}

                    {photo.dataUrl && (
                      <a
                        href={photo.dataUrl}
                        download={photo.name}
                        className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#0B0B0B] px-2.5 py-1 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#080808] transition-colors"
                      >
                        <Download className="w-3 h-3" />
                        Download
                      </a>
                    )}
                  </div>
                </div>

                <div className="bg-[#050505] flex items-center justify-center p-3">
                  {hasRenderableData ? (
                    <img
                      src={photo.dataUrl}
                      alt={`Full-format claim photo: ${photo.name}`}
                      referrerPolicy="no-referrer"
                      onClick={() => setLightboxPhoto(photo)}
                      onError={() =>
                        setFailedIds((prev) => ({ ...prev, [photo.id]: true }))
                      }
                      className="block w-full h-auto max-h-[680px] object-contain cursor-zoom-in rounded-md"
                    />
                  ) : (
                    <div className="w-full py-10 px-4 flex flex-col items-center justify-center text-center space-y-2">
                      <FileImage className="w-8 h-8 text-[#A3A3A3]" />
                      <div className="text-sm font-medium text-[#FFFFFF]">
                        {photo.name} ({formatLabel})
                      </div>
                      <p className="text-xs text-[#A3A3A3] max-w-md">
                        {!photo.dataUrl
                          ? 'Image preview was omitted from compressed local tab snapshot.'
                          : `Your browser does not natively preview ${formatLabel} inline. Use Download above to inspect the original file in full quality.`}
                      </p>
                    </div>
                  )}
                </div>
              </figure>
            );
          })}
        </div>
      </div>

      {lightboxPhoto && lightboxPhoto.dataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full-format photo preview: ${lightboxPhoto.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxPhoto(null);
          }}
        >
          <div className="w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl border border-[#FFFFFF]/18 bg-[#050505] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#FFFFFF]/14 bg-[#111111]">
              <div className="min-w-0 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#FFFFFF] truncate">
                  {lightboxPhoto.name}
                </span>
                <span aria-hidden="true" className="text-[#A3A3A3]/60">
                  ·
                </span>
                <span className="font-mono text-[#A3A3A3]">
                  {formatImageFormatLabel(
                    lightboxPhoto.mimeType,
                    lightboxPhoto.extension,
                  )}
                </span>
                {lightboxPhoto.width && lightboxPhoto.height && (
                  <>
                    <span aria-hidden="true" className="text-[#A3A3A3]/60">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-[#A3A3A3]">
                      {lightboxPhoto.width} × {lightboxPhoto.height} px
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close full-format photo preview"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#1A1A1A] px-3 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#080808] transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Close
                <X className="w-3.5 h-3.5 ml-0.5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-[#050505]">
              <img
                src={lightboxPhoto.dataUrl}
                alt={`Full-resolution claim photo: ${lightboxPhoto.name}`}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[82vh] w-auto h-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
