import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertTriangle, Camera, Check, Keyboard, ScanLine, X } from 'lucide-react';
import { formatNumber } from '../lib/formatters';
import { playScanBeep, type QuickAddFeedback } from './QuickAddBar';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (ean: string) => void | Promise<void>;
  continuous?: boolean;
  lastFeedback?: QuickAddFeedback | null;
  scanCount?: number;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export function BarcodeScannerModal({
  open,
  onClose,
  onScan,
  continuous = false,
  lastFeedback = null,
  scanCount = 0,
}: BarcodeScannerModalProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const lastScanAtRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    if (!open) return;

    handledRef.current = false;
    lastScanAtRef.current = 0;
    setStatus('starting');
    setErrorMsg(null);
    setManualCode('');

    let cancelled = false;
    const readerId = 'lakan-qr-reader';

    async function stopCamera() {
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (!instance) return;
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // ignore stop errors
      }
      try {
        instance.clear();
      } catch {
        // ignore clear errors
      }
    }

    async function startCamera() {
      try {
        const html5QrCode = new Html5Qrcode(readerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: { width: 270, height: 150 },
            aspectRatio: 1.4,
          },
          (decodedText) => {
            if (cancelled) return;
            const clean = decodedText.trim();
            if (!clean) return;

            if (continuous) {
              const now = Date.now();
              // Cooldown de 1.35s entre bipes consecutivos para evitar leituras duplicadas acidentais
              if (now - lastScanAtRef.current < 1350) return;
              lastScanAtRef.current = now;

              if (navigator.vibrate) navigator.vibrate(50);
              playScanBeep(true);
              setFlash(true);
              window.setTimeout(() => setFlash(false), 320);
              void onScanRef.current(clean);
              return;
            }

            if (handledRef.current) return;
            handledRef.current = true;
            if (navigator.vibrate) navigator.vibrate(60);
            playScanBeep(true);
            void stopCamera().finally(() => {
              void onScanRef.current(clean);
            });
          },
          () => {
            // Frame sem código detectado
          }
        );

        if (!cancelled) {
          setStatus('scanning');
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          const msg = err instanceof Error ? err.message : String(err);
          setErrorMsg(
            msg.includes('NotAllowed') || msg.includes('Permission')
              ? 'Permissão de câmera negada. Autorize a câmera nas configurações do navegador ou digite o código abaixo.'
              : 'Não foi possível iniciar a câmera neste dispositivo (verifique HTTPS ou permissão). Use a digitação abaixo.'
          );
        }
      }
    }

    const timer = window.setTimeout(() => {
      void startCamera();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopCamera();
    };
  }, [open, continuous]);

  if (!open) return null;

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    void onScanRef.current(clean);
    if (continuous) {
      setManualCode('');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/[0.1] dark:bg-surface-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white/[0.1]">
              <ScanLine className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {continuous ? 'Coletor Contínuo (+1)' : 'Leitor de Código de Barras'}
                </h2>
                {continuous && scanCount > 0 && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                    {scanCount}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {continuous
                  ? 'Cada leitura soma +1 automaticamente na lista ativa'
                  : 'Posicione o código na área de leitura'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-surface-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera viewport */}
        <div className="p-4">
          <div
            className={`relative overflow-hidden rounded-xl bg-slate-950 transition ${
              flash ? 'ring-4 ring-emerald-500' : ''
            }`}
          >
            <div id="lakan-qr-reader" className="min-h-[230px] w-full" />

            {status === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 text-xs text-slate-300">
                <Camera className="h-6 w-6 animate-pulse text-emerald-400" />
                Iniciando câmera...
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/95 p-5 text-center">
                <AlertTriangle className="h-7 w-7 text-amber-400" />
                <p className="text-xs leading-relaxed text-slate-300">{errorMsg}</p>
              </div>
            )}
          </div>

          {continuous && lastFeedback && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
              <div className="flex min-w-0 items-center gap-1.5">
                <Check className="h-4 w-4 shrink-0" />
                <span className="truncate font-medium">{lastFeedback.descricao}</span>
              </div>
              <span className="shrink-0 font-mono font-bold tabular-nums">
                {formatNumber(lastFeedback.quantidadeTotal)} {lastFeedback.unidade}
              </span>
            </div>
          )}

          {/* Manual EAN fallback */}
          <form onSubmit={handleManualSubmit} className="mt-3.5">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Keyboard className="h-3.5 w-3.5" />
              Código interno ou EAN
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="7894900011517"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-white/[0.1] dark:bg-surface-950 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                {continuous ? '+1' : 'Buscar'}
              </button>
            </div>
          </form>

          {continuous && (
            <button
              type="button"
              onClick={onClose}
              className="mt-3 flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/[0.1] dark:bg-surface-850 dark:text-slate-200 dark:hover:bg-surface-800"
            >
              Concluir leitura
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
