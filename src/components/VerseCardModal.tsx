import React, { useEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';

export interface VerseCardTarget {
  reference: string;
  text: string;
  translation: string;
}

interface VerseCardModalProps {
  target: VerseCardTarget;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type CardThemeId = 'slate' | 'emerald' | 'parchment';

const CARD_THEMES: Record<
  CardThemeId,
  {
    label: string;
    bgTop: string;
    bgBottom: string;
    border: string;
    quote: string;
    text: string;
    ref: string;
    badge: string;
  }
> = {
  slate: {
    label: 'Midnight Slate',
    bgTop: '#0b0f19',
    bgBottom: '#1e293b',
    border: '#334155',
    quote: '#10b981',
    text: '#f8fafc',
    ref: '#34d399',
    badge: '#94a3b8',
  },
  emerald: {
    label: 'Deep Emerald',
    bgTop: '#052e23',
    bgBottom: '#064e3b',
    border: '#10b981',
    quote: '#6ee7b7',
    text: '#ecfdf5',
    ref: '#a7f3d0',
    badge: '#6ee7b7',
  },
  parchment: {
    label: 'Warm Parchment',
    bgTop: '#fdf8f0',
    bgBottom: '#f2e8d5',
    border: '#d6c7a9',
    quote: '#059669',
    text: '#1c1917',
    ref: '#047857',
    badge: '#57534e',
  },
};

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export const VerseCardModal: React.FC<VerseCardModalProps> = ({
  target,
  onClose,
  onNotify,
}) => {
  const [themeId, setThemeId] = useState<CardThemeId>('slate');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const theme = CARD_THEMES[themeId];
    const size = 1080;
    canvas.width = size;
    canvas.height = size;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, theme.bgTop);
    grad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle inset frame
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.45;
    ctx.strokeRect(64, 64, size - 128, size - 128);
    ctx.globalAlpha = 1;

    // Opening decorative quote mark
    ctx.fillStyle = theme.quote;
    ctx.globalAlpha = 0.35;
    ctx.font = 'bold 180px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('“', size / 2, 230);
    ctx.globalAlpha = 1;

    // Choose font size dynamically based on verse length
    const cleanText = target.text.trim();
    const fontSize =
      cleanText.length > 320 ? 34 : cleanText.length > 210 ? 40 : cleanText.length > 130 ? 48 : 56;
    const lineHeight = fontSize * 1.48;
    ctx.font = `${fontSize}px Lora, Georgia, serif`;
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'center';

    const lines = wrapTextLines(ctx, cleanText, size - 220);
    const totalTextHeight = lines.length * lineHeight;
    let y = Math.max(290, (size - totalTextHeight) / 2 + fontSize * 0.25);

    for (const ln of lines) {
      ctx.fillText(ln, size / 2, y);
      y += lineHeight;
    }

    // Divider line
    const divY = Math.min(size - 210, Math.max(y + 28, size * 0.72));
    ctx.strokeStyle = theme.quote;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(size / 2 - 48, divY);
    ctx.lineTo(size / 2 + 48, divY);
    ctx.stroke();

    // Reference
    ctx.fillStyle = theme.ref;
    ctx.font = '600 34px Inter, system-ui, sans-serif';
    ctx.fillText(target.reference, size / 2, divY + 58);

    // Translation & App footer
    ctx.fillStyle = theme.badge;
    ctx.globalAlpha = 0.85;
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillText(`${target.translation}  ·  Daily Bible Reading`, size / 2, size - 102);
    ctx.globalAlpha = 1;
  }, [target, themeId]);

  const makeFilename = () =>
    `${target.reference.toLowerCase().replace(/[^a-z0-9]+/g, '-')}_${target.translation.toLowerCase()}.png`;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = makeFilename();
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify('Verse card saved as PNG');
    }, 'image/png');
  };

  const handleShare = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], makeFilename(), { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: target.reference,
            text: `"${target.text}" — ${target.reference} (${target.translation})`,
          });
          return;
        } catch {
          // User cancelled or share failed; fall back to download
        }
      }
      handleDownload();
    }, 'image/png');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share verse card"
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Share Verse Card
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-inner bg-slate-900">
            <canvas ref={canvasRef} className="w-full h-auto block" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(CARD_THEMES) as CardThemeId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setThemeId(id)}
                className={`py-2 px-2 rounded-xl text-xs font-medium border transition-colors ${
                  themeId === id
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-[#1e293b] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {CARD_THEMES[id].label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              <Download className="w-4 h-4" />
              Save PNG
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
