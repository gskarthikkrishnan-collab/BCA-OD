import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { motion } from 'motion/react';
import { Camera, CameraOff, ImageUp, RefreshCw, ScanLine } from 'lucide-react';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { cn } from '@/lib/utils';

interface QrScannerPanelProps {
  onDetected: (rawText: string) => void;
  className?: string;
}

export function QrScannerPanel({ onDetected, className }: QrScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanAtRef = useRef(0);
  const detectedLockRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const emitDetection = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || detectedLockRef.current) return;
      detectedLockRef.current = true;
      stopCamera();
      onDetected(cleaned);
    },
    [onDetected, stopCamera],
  );

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current || detectedLockRef.current) return;

    const now = performance.now();
    if (
      now - lastScanAtRef.current >= 100 &&
      video.readyState >= video.HAVE_CURRENT_DATA &&
      video.videoWidth > 0 &&
      video.videoHeight > 0
    ) {
      lastScanAtRef.current = now;

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (BarcodeDetectorCtor) {
        try {
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          void detector
            .detect(video)
            .then((codes) => {
              const hit = codes.find((c) => typeof c.rawValue === 'string' && c.rawValue.trim());
              if (hit?.rawValue) {
                emitDetection(hit.rawValue);
              }
            })
            .catch(() => {
              // Fallback handled on canvas below
            });
        } catch {
          // Ignore unsupported format errors
        }
      }

      const targetWidth = Math.min(video.videoWidth, 960);
      const scale = targetWidth / video.videoWidth;
      const targetHeight = Math.max(1, Math.round(video.videoHeight * scale));

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
        const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code && code.data.trim()) {
          emitDetection(code.data);
          return;
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrame);
  }, [emitDetection]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      detectedLockRef.current = false;
      stopCamera();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Live camera is unavailable in this browser context. Use HTTPS or upload a QR image below.',
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: mode },
            audio: false,
          });
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.setAttribute('playsinline', 'true');
          videoRef.current.muted = true;
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setScanning(true);
        lastScanAtRef.current = 0;
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Camera permission denied.';
        setCameraError(
          msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')
            ? 'Camera access was denied. Enable camera permissions in your browser settings or upload a QR image.'
            : `Unable to start camera (${msg}). You can upload a QR image or enter the reference ID manually.`,
        );
        stopCamera();
      }
    },
    [facingMode, scanFrame, stopCamera],
  );

  const toggleFacing = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (scanning) {
      void startCamera(next);
    }
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);

    try {
      const imageUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not load image file.'));
        img.src = imageUrl;
      });
      URL.revokeObjectURL(imageUrl);

      const canvas = canvasRef.current ?? document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas context unavailable.');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!decoded || !decoded.data.trim()) {
        setCameraError('No valid QR code was detected in that image.');
        return;
      }
      stopCamera();
      onDetected(decoded.data.trim());
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to decode QR image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="relative overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[#0C0C0C] aspect-square max-h-[340px] w-full sm:aspect-[16/10] sm:max-h-none flex items-center justify-center">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={cn(
            'h-full w-full object-cover transition-opacity duration-300',
            scanning ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0',
          )}
        />
        <canvas ref={canvasRef} className="hidden" />

        {scanning ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-44 w-44 sm:h-56 sm:w-56 rounded-2xl border border-white/25 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
              <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-lg border-l-2 border-t-2 border-emerald-400" />
              <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-lg border-r-2 border-t-2 border-emerald-400" />
              <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-emerald-400" />
              <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-lg border-b-2 border-r-2 border-emerald-400" />
              <motion.div
                animate={{ y: [12, 160, 12] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="mx-3 h-0.5 rounded-full bg-gradient-to-r from-transparent via-emerald-400 to-transparent"
              />
            </div>
          </div>
        ) : (
          <div className="px-6 text-center space-y-2.5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-white/80">
              <ScanLine className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-white/90">
              Point camera at an OD Pass QR Code
            </p>
            <p className="text-[11px] text-white/55">
              Works directly with printed or digital approved OD PDFs.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] px-3.5 py-2.5 text-xs text-[var(--status-rejected)]">
          {cameraError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {scanning ? (
          <>
            <AnimatedButton variant="danger" size="md" onClick={stopCamera} className="w-full sm:w-auto">
              <CameraOff className="h-4 w-4" />
              <span>Stop Camera</span>
            </AnimatedButton>
            <AnimatedButton variant="secondary" size="md" onClick={toggleFacing} className="w-full sm:w-auto">
              <RefreshCw className="h-4 w-4" />
              <span>Switch Camera ({facingMode === 'environment' ? 'Back' : 'Front'})</span>
            </AnimatedButton>
          </>
        ) : (
          <AnimatedButton
            variant="primary"
            size="md"
            onClick={() => void startCamera(facingMode)}
            className="w-full sm:w-auto"
          >
            <Camera className="h-4 w-4" />
            <span>Start Camera Scanner</span>
          </AnimatedButton>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleImageFile}
        />
        <AnimatedButton
          variant="secondary"
          size="md"
          onClick={() => fileInputRef.current?.click()}
          className="w-full sm:w-auto"
        >
          <ImageUp className="h-4 w-4" />
          <span>Scan QR Image</span>
        </AnimatedButton>
      </div>
    </div>
  );
}
