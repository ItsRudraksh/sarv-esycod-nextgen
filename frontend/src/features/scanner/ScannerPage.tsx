import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api';
import type { QrVerification } from '../../lib/types';
import { formatDateTime } from '../../lib/utils';
import { useBatchDetail } from '../batches/batchQueries';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Textarea } from '../../components/ui/textarea';
import { useBatchVerifications, useQrPayloads, useVerifyQr } from '../print/printQueries';

interface BrowserBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BrowserBarcodeDetector;
  }
}

const FALLBACK_READER_ID = 'esycod-html5-qrcode-reader';
const FILE_READER_ID = 'esycod-html5-qrcode-file';

export function ScannerPage() {
  const params = useParams({ strict: false }) as { batchId?: string };
  const batchId = Number(params.batchId);

  const detailQuery = useBatchDetail(Number.isFinite(batchId) ? batchId : null);
  const verificationsQuery = useBatchVerifications(Number.isFinite(batchId) ? batchId : null);
  const qrPayloadsQuery = useQrPayloads(Number.isFinite(batchId) ? batchId : null);
  const verifyMutation = useVerifyQr();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const html5ScannerRef = useRef<Html5Qrcode | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [usingHtml5Fallback, setUsingHtml5Fallback] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualPayload, setManualPayload] = useState('');
  const [lastResult, setLastResult] = useState<QrVerification | null>(null);
  const [decodingPhoto, setDecodingPhoto] = useState(false);

  const batch = detailQuery.data;
  const verifications = verificationsQuery.data ?? [];
  const qrPayloads = qrPayloadsQuery.data ?? [];

  const activeContainers = (batch?.containers ?? []).filter((c) => !c.isScrapped);
  const verifiedContainerIds = new Set(
    verifications.filter((v) => v.matchStatus === 'MATCHED').map((v) => v.containerId),
  );
  const verifiedCount = activeContainers.filter((c) => verifiedContainerIds.has(c.id)).length;

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  async function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (html5ScannerRef.current) {
      try {
        if (html5ScannerRef.current.isScanning) {
          await html5ScannerRef.current.stop();
        }
        html5ScannerRef.current.clear();
      } catch {
        // Ignore cleanup errors on unmount
      }
      html5ScannerRef.current = null;
    }
    setCameraActive(false);
    setUsingHtml5Fallback(false);
  }

  async function startCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API unavailable in this browser. Upload a label photo or paste a signed QR payload below.');
      return;
    }

    // Use native BarcodeDetector on Chromium; fall back to html5-qrcode on Safari / iPhone Duo / Firefox
    if (typeof window.BarcodeDetector === 'function') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setUsingHtml5Fallback(false);
        setCameraActive(true);
        return;
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Unable to access camera: ${err.message}. You can upload a label photo or paste a signed QR payload below.`
            : 'Unable to access camera.',
        );
        return;
      }
    }

    try {
      const scanner = new Html5Qrcode(FALLBACK_READER_ID);
      html5ScannerRef.current = scanner;
      setUsingHtml5Fallback(true);
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void stopCamera();
          setManualPayload(decodedText);
          void submitVerification(decodedText);
        },
        () => {
          // Ignore per-frame miss noise
        },
      );
      setCameraActive(true);
    } catch (err) {
      setUsingHtml5Fallback(false);
      setCameraError(
        err instanceof Error
          ? `Unable to start cross-browser QR scanner: ${err.message}. Use Upload Label Photo or paste the QR payload below.`
          : 'Unable to start camera scanner.',
      );
    }
  }

  function captureCompressedWebp(): string | undefined {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraActive || usingHtml5Fallback || video.videoWidth === 0) {
      return undefined;
    }
    const maxWidth = 640;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.72);
  }

  async function compressFileToWebp(file: File): Promise<string | undefined> {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    try {
      const bitmap = await createImageBitmap(file);
      const maxWidth = 640;
      const scale = Math.min(1, maxWidth / bitmap.width);
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        bitmap.close();
        return undefined;
      }
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return canvas.toDataURL('image/webp', 0.72);
    } catch {
      return undefined;
    }
  }

  async function handleLabelPhotoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setDecodingPhoto(true);
    try {
      let decoded: string | null = null;

      if (typeof window.BarcodeDetector === 'function') {
        try {
          const bitmap = await createImageBitmap(file);
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          const codes = await detector.detect(bitmap);
          bitmap.close();
          if (codes.length > 0 && codes[0].rawValue) {
            decoded = codes[0].rawValue;
          }
        } catch {
          // Fall through to html5-qrcode file decoder
        }
      }

      if (!decoded) {
        const fileScanner = new Html5Qrcode(FILE_READER_ID);
        try {
          decoded = await fileScanner.scanFile(file, false);
        } finally {
          fileScanner.clear();
        }
      }

      if (!decoded) {
        toast.error('No QR code detected in the uploaded label photo.');
        return;
      }

      const proofWebpBase64 = await compressFileToWebp(file);
      setManualPayload(decoded);
      await submitVerification(decoded, proofWebpBase64);
    } catch {
      toast.error('Unable to decode QR code from uploaded image. Ensure the label QR is sharp and well-lit.');
    } finally {
      setDecodingPhoto(false);
    }
  }

  async function scanFromCameraFrame() {
    if (!videoRef.current || !cameraActive || usingHtml5Fallback) return;
    if (!window.BarcodeDetector) {
      toast.info('Native BarcodeDetector is not enabled; upload a label photo or paste the QR string below.');
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const codes = await detector.detect(videoRef.current);
      if (codes.length === 0) {
        toast.info('No QR code detected in frame — hold steady and try again.');
        return;
      }
      const rawValue = codes[0].rawValue;
      const proofWebpBase64 = captureCompressedWebp();
      await submitVerification(rawValue, proofWebpBase64);
    } catch {
      toast.error('QR scan failed on current frame.');
    }
  }

  async function submitVerification(qrPayload: string, proofWebpBase64?: string) {
    if (!batch || !qrPayload.trim()) {
      toast.error('Enter or scan a QR payload first.');
      return;
    }
    try {
      const res = await verifyMutation.mutateAsync({
        batchId: batch.id,
        payload: {
          qrPayload: qrPayload.trim(),
          proofWebpBase64,
        },
      });
      setLastResult(res);
      if (res.matchStatus === 'MATCHED') {
        toast.success(`Verified container ${res.containerNo} (${res.scannedSscc})`);
      } else if (res.matchStatus === 'INVALID_SIGNATURE') {
        toast.error('INVALID SIGNATURE: Cryptographic Ed25519 verification failed!');
      } else {
        toast.error('MISMATCH: QR payload does not match this batch or container.');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Verification request failed.');
    }
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <div className="h-9 w-56 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="h-64 animate-pulse rounded-xl bg-surface-subtle" />
      </div>
    );
  }

  if (detailQuery.isError || !batch) {
    return (
      <div className="p-4 sm:p-6">
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive-soft p-4 text-sm text-destructive">
          Unable to load batch for QR Verification.
        </div>
      </div>
    );
  }

  return (
    <div className="@container mx-auto min-h-dvh max-w-5xl space-y-6 p-4 safe-area-bottom sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              to="/batches"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
              Batches
            </Link>
            <Badge variant={batch.status === 4 ? 'cyan' : 'success'}>
              {verifiedCount} / {activeContainers.length} Verified
            </Badge>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            QR Verification Scanner — <span className="font-mono text-primary">{batch.batchNo}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Verify Ed25519 signed container labels via live camera, uploaded label photo, or manual payload. Once all active containers match, the batch automatically transitions to <strong>VERIFIED</strong>.
          </p>
        </div>

        <Button asChild variant="outline" className="min-h-11">
          <Link to="/batches/$batchId/print" params={{ batchId: String(batch.id) }}>
            <Printer className="size-4" />
            Print Center
          </Link>
        </Button>
      </div>

      {/* Instant Verdict Banner */}
      {lastResult && (
        <div
          role="status"
          className={
            lastResult.matchStatus === 'MATCHED'
              ? 'flex items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950'
              : 'flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive-soft p-4 text-destructive'
          }
        >
          {lastResult.matchStatus === 'MATCHED' ? (
            <ShieldCheck className="mt-0.5 size-6 shrink-0 text-emerald-600" />
          ) : (
            <ShieldAlert className="mt-0.5 size-6 shrink-0 text-destructive" />
          )}
          <div className="min-w-0 space-y-1">
            <p className="font-bold">
              {lastResult.matchStatus === 'MATCHED'
                ? `AUTHENTIC & MATCHED — ${lastResult.containerNo} (${lastResult.scannedSscc})`
                : `${lastResult.matchStatus} — Cryptographic Verification Failed`}
            </p>
            <p className="font-mono text-xs">
              Signature Valid: {String(lastResult.signatureValid)} • UPIC: {lastResult.scannedUpic} • Batch: {lastResult.scannedBatchNo}
              {lastResult.proofSha256 ? ` • Proof SHA-256: ${lastResult.proofSha256.slice(0, 16)}…` : ''}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 @3xl:grid-cols-2">
        {/* Camera & Photo Scanner Panel */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Camera className="size-4 text-primary" />
              Live Camera &amp; Label Photo Verification
            </CardTitle>
            <CardDescription>
              Native BarcodeDetector with automatic html5-qrcode fallback for Safari/iPhone Duo/Firefox + WebP proof capture (&lt; 150 KB).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-slate-950">
              <video
                ref={videoRef}
                playsInline
                muted
                className={usingHtml5Fallback ? 'hidden' : 'size-full object-cover'}
              />
              <div
                id={FALLBACK_READER_ID}
                className={usingHtml5Fallback ? 'size-full' : 'hidden'}
              />
              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-slate-300">
                  <Camera className="size-8 opacity-60" />
                  <p className="text-xs">Camera idle. Start camera or upload a printed label photo.</p>
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
              <div id={FILE_READER_ID} className="hidden" />
            </div>

            {cameraError && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{cameraError}</p>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleLabelPhotoUpload(e)}
              className="hidden"
              aria-label="Upload printed label photo for QR verification"
            />

            <div className="flex flex-wrap gap-2">
              {!cameraActive ? (
                <Button className="min-h-11 flex-1" onClick={() => void startCamera()}>
                  <Camera className="size-4" />
                  Start Camera
                </Button>
              ) : (
                <>
                  {!usingHtml5Fallback && (
                    <Button className="min-h-11 flex-1" onClick={() => void scanFromCameraFrame()}>
                      <Sparkles className="size-4" />
                      Capture &amp; Verify Frame
                    </Button>
                  )}
                  <Button variant="outline" className="min-h-11" onClick={() => void stopCamera()}>
                    <CameraOff className="size-4" />
                    Stop
                  </Button>
                </>
              )}

              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={decodingPhoto || verifyMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageUp className="size-4" />
                {decodingPhoto ? 'Decoding…' : 'Upload Label Photo'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Manual / Desktop Payload Verification Panel */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Manual / Signed Payload Verification</CardTitle>
            <CardDescription>
              Paste any signed v2 QR string (or click a container below to pre-fill and test single-byte tamper detection).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              rows={5}
              value={manualPayload}
              onChange={(e) => setManualPayload(e.target.value)}
              placeholder="UPIC|API|BRAND|MFG|ADD|BATCH|SIZE|MFG_DATE|EXP_DATE|SSCC|LICENCE|STORAGE|GROSS|NET|VER=2|SIG=..."
              className="font-mono text-xs"
            />
            <Button
              className="min-h-11 w-full"
              disabled={verifyMutation.isPending || manualPayload.trim().length === 0}
              onClick={() => void submitVerification(manualPayload, captureCompressedWebp())}
            >
              <CheckCircle2 className="size-4" />
              Verify Signed QR Payload
            </Button>

            {qrPayloads.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs font-medium text-muted-foreground">Quick-load container payload (for testing):</p>
                <div className="flex flex-wrap gap-1.5">
                  {qrPayloads.slice(0, 6).map((item) => (
                    <Button
                      key={item.containerId}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-9 font-mono text-xs"
                      onClick={() => setManualPayload(item.qrPayload)}
                    >
                      {item.containerNo}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Verification History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Verification Log ({verifications.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {verifications.length === 0 ? (
            <p className="text-sm text-muted-foreground">No QR scans recorded for this batch yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Container</th>
                    <th className="py-2 pr-3">Scanned SSCC</th>
                    <th className="py-2 pr-3">Verdict</th>
                    <th className="py-2 pr-3">Verified By</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {verifications.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 pr-3 font-medium">{v.containerNo}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{v.scannedSscc}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={v.matchStatus === 'MATCHED' ? 'success' : 'destructive'}>
                          {v.matchStatus}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">{v.verifiedByName}</td>
                      <td className="py-2.5 font-mono text-xs text-muted-foreground">{formatDateTime(v.verifiedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
