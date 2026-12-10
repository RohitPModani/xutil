import { useEffect, useRef, useState } from 'react';
import { BarcodeFormat, BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { DecodeHintType, type Result } from '@zxing/library';
import { Camera } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, EmptyState, FileDrop, KeyValueList, Output, Panel, PreviewBox, TwoPane } from '../../ui';

interface Decoded {
  format: string;
  value: string;
}

// Enough for any phone photo of a code; keeps decoding quick and under Safari's canvas limit.
const MAX_SIDE = 1600;
/**
 * Degrees the image is turned by until a code is read. ZXing misjudges the
 * size of about 1 in 20 clean, upright QR codes; a small tilt changes its
 * measurement, and no code in 1,500 was missed at all three angles.
 */
const TILTS = [0, 5, 10];
const NOT_FOUND = 'No barcode or QR code was found in this image. Try a sharper, larger or better-lit picture.';

const describe = (r: Result): Decoded => ({ format: BarcodeFormat[r.getBarcodeFormat()].replace(/_/g, ' '), value: r.getText() });

export default function BarcodeReader() {
  const reader = useRef<BrowserMultiFormatReader | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [state, setState] = useState<{ result: Decoded | null; error: string; busy: boolean }>({ result: null, error: '', busy: false });

  const [scanning, setScanning] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  // Pasted screenshots are read like a chosen file.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const image = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!image) return;
      setScanning(false);
      setFile(image);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  // The camera runs only while `scanning`, and stops at the first code it reads.
  useEffect(() => {
    const el = video.current;
    if (!scanning || !el) return;
    let live = true;
    let controls: IScannerControls | undefined;
    setState({ result: null, error: '', busy: true });
    new BrowserMultiFormatReader()
      .decodeFromConstraints({ video: { facingMode: 'environment' } }, el, (r) => {
        if (!r || !live) return;
        setState({ result: describe(r), error: '', busy: false });
        setScanning(false);
      })
      .then((c) => {
        controls = c;
        if (!live) c.stop();
      })
      .catch((e: unknown) => {
        if (!live) return;
        const denied = e instanceof DOMException && e.name === 'NotAllowedError';
        setState({ result: null, error: denied ? 'Camera access was refused. Allow it in the browser’s site settings, or choose an image instead.' : 'No camera could be started. Choose an image instead.', busy: false });
        setScanning(false);
      });
    return () => {
      live = false;
      controls?.stop();
      setState((s) => (s.busy ? { ...s, busy: false } : s));
    };
  }, [scanning]);

  const toggleCamera = () => {
    setFile(null);
    setScanning((on) => !on);
  };

  // Decode as soon as an image is chosen; the previous result is cleared first.
  useEffect(() => {
    if (!file) {
      setUrl('');
      setState({ result: null, error: '', busy: false });
      return;
    }
    let live = true;
    const src = URL.createObjectURL(file);
    setUrl(src);
    setState({ result: null, error: '', busy: true });
    const img = new Image();
    img.onload = () => {
      if (!live) return;
      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setState({ result: null, error: 'Canvas is not supported in this browser.', busy: false });
        return;
      }
      reader.current ??= new BrowserMultiFormatReader(new Map([[DecodeHintType.TRY_HARDER, true]]));
      for (const tilt of TILTS) {
        const a = (tilt * Math.PI) / 180;
        // Setting the size also clears the canvas and resets its transform.
        canvas.width = Math.ceil(w * Math.cos(a) + h * Math.sin(a));
        canvas.height = Math.ceil(w * Math.sin(a) + h * Math.cos(a));
        ctx.imageSmoothingQuality = 'high';
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(a);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        try {
          const r = reader.current.decodeFromCanvas(canvas);
          setState({ result: describe(r), error: '', busy: false });
          return;
        } catch {
          // Not read at this angle.
        }
      }
      setState({ result: null, error: NOT_FOUND, busy: false });
    };
    img.onerror = () => live && setState({ result: null, error: 'That file could not be read as an image.', busy: false });
    img.src = src;
    return () => {
      live = false;
      URL.revokeObjectURL(src);
    };
  }, [file]);

  return (
    <ToolPage id="barcode_reader">
      <Panel title="Read">
        <TwoPane>
          <div>
            <FileDrop accept="image/*" label="Choose an image" maxSizeMB={10} file={file} onFile={(f) => { setScanning(false); setFile(f); }} onClear={() => setFile(null)} />
            {'mediaDevices' in navigator && (
              <Button className="mt-3" icon={<Camera className="h-4 w-4" aria-hidden="true" />} onClick={toggleCamera}>
                {scanning ? 'Stop the camera' : 'Use the camera'}
              </Button>
            )}
            <PreviewBox height="h-64" className="mt-3">
              {scanning ? (
                <video ref={video} muted playsInline aria-label="Camera preview" className="max-h-full max-w-full" />
              ) : url ? (
                <img src={url} alt={`Uploaded image ${file?.name ?? ''}`} className="max-h-full max-w-full object-contain" />
              ) : (
                <EmptyState>Drop or paste a photo or screenshot of a barcode or QR code</EmptyState>
              )}
            </PreviewBox>
          </div>
          <Output label={scanning ? 'Hold a code in front of the camera' : state.busy ? 'Reading…' : 'Decoded value'} value={state.result?.value ?? ''} rows={6} placeholder="The decoded value appears here">
            {state.result ? (
              <KeyValueList
                items={[
                  { label: 'Format', value: state.result.format, mono: false },
                  { label: 'Value', value: state.result.value },
                ]}
              />
            ) : undefined}
          </Output>
        </TwoPane>
        {state.error && (
          <Callout tone="error" className="mt-4">
            {state.error}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
