import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertTriangle, Camera, Keyboard, ScanLine, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (ean: string) => void;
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

export function BarcodeScannerModal({ open, onClose, onScan }: BarcodeScannerModalProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;

    handledRef.current = false;
    setStatus('starting');
    setErrorMsg(null);
    setManualCode('');

    let cancelled = false;
    const readerId = 'lakan-qr-reader';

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
            if (handledRef.current || cancelled) return;
            handledRef.current = true;
            if (navigator.vibrate) {
              navigator.vibrate(60);
            }
            const clean = decodedText.trim();
            void stopCamera().finally(() => {
              onScan(clean);
            });
          },
          () => {
            // Frame sem código detectado — silencioso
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
              ? 'Permissão de câmera negada. Autorize a câmera nas configurações do navegador ou digite o EAN manualmente abaixo.'
              : 'Não foi possível iniciar a câmera neste dispositivo (verifique HTTPS ou permissão). Use a digitação manual abaixo.'
          );
        }
      }
    }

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

    const timer = window.setTimeout(() => {
      void startCamera();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopCamera();
    };
  }, [open, onScan]);

  if (!open) return null;

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    onScan(clean);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-surface-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <ScanLine className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Leitor de Código de Barras (EAN)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Aponte a câmera traseira para o código do produto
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
          <div className="relative overflow-hidden rounded-xl bg-slate-950">
            <div id="lakan-qr-reader" className="min-h-[240px] w-full" />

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

          {/* Manual EAN fallback */}
          <form onSubmit={handleManualSubmit} className="mt-4">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <Keyboard className="h-3.5 w-3.5" />
              Ou digite / bipe o EAN ou Código interno:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Ex.: 7894900011517"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-surface-950 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                Buscar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
