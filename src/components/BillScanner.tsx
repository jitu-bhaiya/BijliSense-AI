import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  RotateCcw,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { electricityApi } from '../services/api.ts';
import type { BillScanResult } from '../types/index.ts';
import { formatInr } from '../utils/indianStates.ts';

interface BillScannerProps {
  onExtracted: (extracted: BillScanResult) => void;
  onError?: (message: string) => void;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;

async function fileToDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'application/pdf') {
    return { dataUrl: rawUrl, mimeType: 'application/pdf' };
  }

  const normalizedMime = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const needsTranscode = !['image/jpeg', 'image/png', 'image/webp'].includes(normalizedMime);

  if (!needsTranscode && file.size <= 1.8 * 1024 * 1024) {
    return { dataUrl: rawUrl, mimeType: normalizedMime };
  }

  // Downscale large camera photos cleanly on canvas so Vision OCR runs fast under 6 MB
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1800;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawUrl, mimeType: file.type });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve({
        dataUrl: canvas.toDataURL('image/jpeg', 0.86),
        mimeType: 'image/jpeg',
      });
    };
    img.onerror = () => resolve({ dataUrl: rawUrl, mimeType: file.type });
    img.src = rawUrl;
  });
}

export default function BillScanner({ onExtracted, onError }: BillScannerProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFileName, setPreviewFileName] = useState<string | null>(null);
  const [isPdfPreview, setIsPdfPreview] = useState(false);
  const [lastResult, setLastResult] = useState<BillScanResult | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    if (cameraOpen && streamRef.current && videoRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => undefined);
    }
  }, [cameraOpen, cameraStarting]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const runVisionScan = async (dataUrl: string, mimeType: string, label: string) => {
    setScanning(true);
    setLastResult(null);
    setPreviewFileName(label);
    setIsPdfPreview(mimeType === 'application/pdf');
    setPreviewUrl(mimeType === 'application/pdf' ? null : dataUrl);

    try {
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const res = await electricityApi.scan({ base64Data, mimeType });
      setLastResult(res.extracted);
      onExtracted(res.extracted);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('Unable to scan bill document.', 'बिल दस्तावेज़ स्कैन नहीं हो सका।');
      onError?.(msg);
    } finally {
      setScanning(false);
    }
  };

  const processFile = async (file: File) => {
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
    if (!ALLOWED_TYPES.has(file.type) && !isImage) {
      onError?.(t('Please select a JPG, PNG, WebP photo or PDF of your electricity bill.', 'कृपया बिजली बिल की फोटो (जेपीजी, पीएनजी, वेबपी) या पीडीएफ फ़ाइल चुनें।'));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES && file.type === 'application/pdf') {
      onError?.(t('PDF bill is too large. Please upload a PDF under 6 MB.', 'पीडीएफ फ़ाइल बहुत बड़ी है। कृपया 6 एमबी से कम की पीडीएफ चुनें।'));
      return;
    }
    if (file.size > 16 * 1024 * 1024) {
      onError?.(t('Selected photo is too large. Please keep files under 16 MB.', 'चुनी गई फोटो बहुत बड़ी है। कृपया 16 एमबी से कम की फ़ाइल रखें।'));
      return;
    }

    try {
      const { dataUrl, mimeType } = await fileToDataUrl(file);
      const approxBytes = Math.ceil((dataUrl.length * 3) / 4);
      if (approxBytes > MAX_UPLOAD_BYTES) {
        onError?.(t('Compressed image still exceeds 6 MB. Please select a smaller photo.', 'कम्प्रेस की गई फोटो अभी भी 6 एमबी से अधिक है। कृपया छोटी फोटो चुनें।'));
        return;
      }
      await runVisionScan(dataUrl, mimeType, file.name);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : t('Could not read the selected file.', 'चुनी गई फ़ाइल पढ़ी नहीं जा सकी।'));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await processFile(file);
    }
  };

  const handleOpenCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      mobileCameraInputRef.current?.click();
      return;
    }

    setCameraStarting(true);
    setCameraOpen(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch {
      stopCamera();
      // Fall back cleanly to native capture picker on mobile/restricted browsers
      mobileCameraInputRef.current?.click();
    } finally {
      setCameraStarting(false);
    }
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      onError?.(t('Camera feed is still warming up. Please wait a second and try again.', 'कैमरा अभी शुरू हो रहा है। कृपया एक सेकंड प्रतीक्षा करके पुनः प्रयास करें।'));
      return;
    }

    const maxDim = 1800;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onError?.(t('Could not capture photo from camera.', 'कैमरे से फोटो नहीं ली जा सकी।'));
      return;
    }

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    await runVisionScan(dataUrl, 'image/jpeg', `camera-bill-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.jpg`);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleReset = () => {
    stopCamera();
    setPreviewUrl(null);
    setPreviewFileName(null);
    setIsPdfPreview(false);
    setLastResult(null);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`rounded-xl border transition-colors p-4 space-y-3 ${
        dragOver
          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50'
          : 'border-dashed border-teal-400/80 dark:border-teal-700 bg-teal-50/40 dark:bg-teal-950/25'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <span>{t('BillScanner (Gemini Vision OCR)', 'स्मार्ट बिल स्कैनर')}</span>
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t(
              'Capture a camera photo or select a bill image / PDF to auto-fill amount, units consumed, and due date.',
              'राशि, खर्च यूनिट और अंतिम तिथि अपने आप भरने के लिए कैमरे से फोटो लें या बिल इमेज / पीडीएफ चुनें।'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={scanning || cameraOpen}
            onClick={handleOpenCamera}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1F3A] dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 rounded-lg transition-colors disabled:opacity-60"
          >
            <Camera className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
            <span>{t('Capture Photo', 'कैमरा फोटो लें')}</span>
          </button>

          <button
            type="button"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors disabled:opacity-60"
          >
            {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>{scanning ? t('Scanning Bill...', 'बिल स्कैन हो रहा है...') : t('Select Photo / PDF', 'फोटो / पीडीएफ चुनें')}</span>
          </button>
        </div>
      </div>

      {/* Hidden inputs for file picker & native mobile camera fallback */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={mobileCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Live Camera Viewfinder */}
      {cameraOpen && (
        <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-950 space-y-0">
          <div className="relative aspect-[4/3] w-full bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {cameraStarting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/75 text-white text-xs">
                <Loader2 className="h-5 w-5 animate-spin text-teal-400" />
                <span>{t('Starting camera...', 'कैमरा शुरू हो रहा है...')}</span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-teal-400/70 rounded-lg" />
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-900 text-xs">
            <span className="text-slate-300">{t('Align bill totals & due date inside frame', 'बिल राशि व अंतिम तिथि को फ्रेम में रखें')}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 font-medium"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t('Cancel', 'रद्द करें')}</span>
              </button>
              <button
                type="button"
                disabled={cameraStarting}
                onClick={handleCaptureFrame}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold disabled:opacity-60"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{t('Snap & Scan', 'फोटो लें व स्कैन करें')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drag & drop hint when idle */}
      {!cameraOpen && !scanning && !previewFileName && (
        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ImagePlus className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          <span>{t('Tip: You can also drag and drop a JPG, PNG, WebP bill photo or PDF right here.', 'सुझाव: आप बिजली बिल की फोटो या पीडीएफ फ़ाइल यहाँ ड्रैग-ड्रॉप भी कर सकते हैं।')}</span>
        </div>
      )}

      {/* Preview + Vision OCR Status */}
      {(previewFileName || scanning) && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-start gap-3">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Captured electricity bill preview"
              className="w-16 h-16 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
              {isPdfPreview ? (
                <FileText className="h-6 w-6 text-teal-700 dark:text-teal-400" />
              ) : (
                <Loader2 className="h-5 w-5 animate-spin text-teal-700 dark:text-teal-400" />
              )}
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                {previewFileName || t('Bill document', 'बिल दस्तावेज़')}
              </p>
              {!scanning && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 shrink-0"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t('Clear', 'हटाएं')}</span>
                </button>
              )}
            </div>

            {scanning && (
              <p className="text-xs text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>{t('Reading bill amount, units consumed, and due date with Gemini Vision...', 'एआई स्कैनर से बिल राशि, यूनिट और अंतिम तिथि पढ़ी जा रही है...')}</span>
              </p>
            )}

            {!scanning && lastResult && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('Auto-populated into analyzer form', 'फॉर्म में जानकारी अपने आप भर दी गई')}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2 py-1">
                    <span className="block text-slate-500 dark:text-slate-400">{t('Bill Amount', 'बिल राशि')}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {lastResult.billAmountInr ? formatInr(lastResult.billAmountInr) : t('Not found', 'नहीं मिला')}
                    </span>
                  </div>
                  <div className="rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2 py-1">
                    <span className="block text-slate-500 dark:text-slate-400">{t('Units', 'यूनिट')}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {lastResult.unitsKwh ? `${lastResult.unitsKwh} ${t('kWh', 'यूनिट')}` : t('Not found', 'नहीं मिला')}
                    </span>
                  </div>
                  <div className="rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2 py-1">
                    <span className="block text-slate-500 dark:text-slate-400">{t('Due Date', 'अंतिम तिथि')}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {lastResult.dueDate || t('Not found', 'नहीं मिला')}
                    </span>
                  </div>
                </div>
                {lastResult.confidenceNote && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lastResult.confidenceNote}
                    {typeof lastResult.fixedChargeInr === 'number' && lastResult.fixedChargeInr > 0
                      ? ` ${t('Fixed charge detected:', 'फिक्स्ड चार्ज:')} ${formatInr(lastResult.fixedChargeInr)}.`
                      : ''}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
