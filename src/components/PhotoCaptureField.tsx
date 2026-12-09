import {
  AlertCircle,
  Camera,
  Check,
  FlipHorizontal2,
  ImagePlus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

interface PhotoCaptureFieldProps {
  photoDataUrl?: string;
  onChangePhoto: (dataUrl: string | undefined) => void;
  caption?: string;
  onChangeCaption?: (caption: string) => void;
  onError?: (message: string | null) => void;
  label?: string;
  helperText?: string;
  compact?: boolean;
}

export function PhotoCaptureField({
  photoDataUrl,
  onChangePhoto,
  caption = '',
  onChangeCaption,
  onError,
  label = 'Tree Field Photo (Optional, JPEG/PNG/WebP ≤ 5 MB)',
  helperText = 'Use your device camera right at the tree or upload an image from your gallery.',
  compact = false,
}: PhotoCaptureFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const reportError = (msg: string | null) => {
    setLocalError(msg);
    onError?.(msg);
  };

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Live browser camera is unavailable in this environment. You can still upload a photo file directly.'
        );
        return;
      }

      stopCameraStream();
      setCameraLoading(true);
      setCameraError(null);
      setCapturedPreview(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings or upload a photo file instead.'
            : 'No accessible camera was detected on this device. Please upload an image file instead.';
        setCameraError(msg);
      } finally {
        setCameraLoading(false);
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (cameraOpen) {
      startCamera(facingMode);
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [cameraOpen, facingMode, startCamera, stopCameraStream]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cameraOpen) {
        setCameraOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cameraOpen]);

async function compressImageToSafeDataUrl(
  source: HTMLImageElement | HTMLVideoElement,
  sourceWidth: number,
  sourceHeight: number
): Promise<string> {
  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 768, quality: 0.72 },
    { maxDim: 640, quality: 0.62 },
    { maxDim: 512, quality: 0.52 },
    { maxDim: 440, quality: 0.45 },
    { maxDim: 360, quality: 0.38 },
  ];

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sourceWidth * scale));
    canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= 92000) {
      return dataUrl;
    }
  }

  const fallbackScale = Math.min(1, 280 / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * fallbackScale));
  canvas.height = Math.max(1, Math.round(sourceHeight * fallbackScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.35);
}

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reportError(
        'Unsupported image format. Please choose a JPEG, PNG, or WebP photo.'
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reportError('Photo must be 5 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        void compressImageToSafeDataUrl(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height
        )
          .then((compressed) => {
            onChangePhoto(compressed);
            reportError(null);
          })
          .catch(() => {
            reportError('Could not process selected photo. Please try another image.');
          });
      };
      img.onerror = () => {
        reportError('Could not decode the selected image file.');
      };
      img.src = rawUrl;
    };
    reader.onerror = () => {
      reportError('Could not read the selected image file. Please try another photo.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleTakeSnapshot = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera stream is still initializing. Wait a moment and try again.');
      return;
    }

    void compressImageToSafeDataUrl(video, video.videoWidth, video.videoHeight)
      .then((dataUrl) => {
        setCapturedPreview(dataUrl);
      })
      .catch(() => {
        setCameraError('Could not capture snapshot from camera.');
      });
  };

  const handleConfirmSnapshot = () => {
    if (!capturedPreview) return;
    onChangePhoto(capturedPreview);
    reportError(null);
    setCameraOpen(false);
    setCapturedPreview(null);
  };

  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ImagePlus
              className="h-4 w-4 text-[var(--accent-text)] shrink-0"
              aria-hidden="true"
            />
            <span>{label}</span>
          </div>
          {!compact && (
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {helperText}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            reportError(null);
            setCameraOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Open Camera</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Upload Image</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          aria-label="Upload tree image file"
          className="sr-only"
        />
      </div>

      {localError && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-800 dark:text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{localError}</span>
        </div>
      )}

      {photoDataUrl && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
          <img
            src={photoDataUrl}
            alt="Tree photo preview"
            className="h-20 w-28 rounded-md object-cover border border-[var(--border-subtle)] shrink-0"
          />
          <div className="flex-1 min-w-0 space-y-2">
            {onChangeCaption && (
              <input
                type="text"
                value={caption}
                onChange={(e) => onChangeCaption(e.target.value)}
                placeholder="Add a short photo caption (e.g., Fresh leaves after watering)..."
                aria-label="Photo caption"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            )}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
              >
                Retake with camera
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangePhoto(undefined);
                  onChangeCaption?.('');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove photo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Camera Capture Modal */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="camera-modal-title"
          onClick={() => setCameraOpen(false)}
        >
          <div
            className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-2xl max-w-xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5">
                <Camera
                  className="h-5 w-5 text-[var(--accent-text)]"
                  aria-hidden="true"
                />
                <div>
                  <h3
                    id="camera-modal-title"
                    className="text-base font-bold text-[var(--text-primary)]"
                  >
                    Capture Tree Photo
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Point your camera at the tree or sapling tag
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                aria-label="Close camera"
                className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {cameraError ? (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 p-4 space-y-3 text-sm text-amber-950 dark:text-amber-100">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <p className="leading-relaxed">{cameraError}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCameraOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Choose Image File Instead</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry Camera</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center border border-[var(--border-subtle)]">
                  {capturedPreview ? (
                    <img
                      src={capturedPreview}
                      alt="Captured sapling snapshot"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      {cameraLoading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white text-sm font-medium">
                          Starting camera...
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {!cameraError && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {!capturedPreview ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setFacingMode((m) =>
                            m === 'environment' ? 'user' : 'environment'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                      >
                        <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
                        <span>Switch Camera</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCameraOpen(false)}
                          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleTakeSnapshot}
                          disabled={cameraLoading}
                          className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                        >
                          <Camera className="h-4 w-4" aria-hidden="true" />
                          <span>Capture Photo</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setCapturedPreview(null)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <span>Retake</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmSnapshot}
                        className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Use This Photo</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
