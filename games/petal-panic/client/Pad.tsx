import { useRef, useState } from 'react';
import { useIsTouch } from '@gfc/kit/client';
import { DX, DY, type Dir } from '../shared';

/**
 * A thumb pad and a plant button for phones: in the margins beside the garden when held
 * sideways, in a row below it when upright. Slide the thumb to change direction.
 */
export function Pad({ onDir, onPlant }: { onDir: (d: Dir) => void; onPlant: () => void }) {
  const touch = useIsTouch();
  const [dir, setDir] = useState<Dir>(0);
  const held = useRef<Dir>(0);
  if (!touch) return null;

  const set = (d: Dir) => {
    if (held.current === d) return;
    held.current = d;
    setDir(d);
    onDir(d);
  };
  const aim = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - b.left - b.width / 2;
    const y = e.clientY - b.top - b.height / 2;
    if (Math.hypot(x, y) < b.width * 0.12) return set(0);
    set(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 4);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between p-2 portrait:static portrait:items-center portrait:px-3 portrait:pt-4">
      <div
        aria-label="Move"
        className="pointer-events-auto relative h-32 w-32 touch-none select-none rounded-full border-[3px] border-white/70 bg-[#2b2140]/55 portrait:h-40 portrait:w-40"
        onPointerDown={(e) => {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Capture only keeps the pad held when the thumb slides off.
          }
          aim(e);
        }}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'touch') && aim(e)}
        onPointerUp={() => set(0)}
        onPointerCancel={() => set(0)}
        onLostPointerCapture={() => set(0)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {([1, 2, 3, 4] as const).map((d) => (
          <span
            key={d}
            className={`absolute left-1/2 top-1/2 -ml-3 -mt-3 flex h-6 w-6 items-center justify-center text-xl font-extrabold ${dir === d ? 'text-yellow' : 'text-white/80'}`}
            style={{ transform: `translate(${DX[d] * 190}%, ${DY[d] * 190}%) rotate(${(d - 1) * 90}deg)` }}
          >
            ➤
          </span>
        ))}
        <span
          className="absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 rounded-full bg-white/85 transition-transform"
          style={{ transform: `translate(${DX[dir] * 45}%, ${DY[dir] * 45}%)` }}
        />
      </div>
      <button
        aria-label="Plant a seed-bomb"
        className="pointer-events-auto h-24 w-24 touch-none select-none rounded-full border-[3px] border-white/70 bg-pink/85 text-4xl shadow-lg active:scale-95 portrait:h-28 portrait:w-28"
        onPointerDown={(e) => {
          e.preventDefault();
          onPlant();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        🌸
      </button>
    </div>
  );
}
