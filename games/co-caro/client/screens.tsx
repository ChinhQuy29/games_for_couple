import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useIsTouch } from '@gfc/kit/client';
import { SIZES } from '../shared';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice, FirstChoice, Avatar } = kit;

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  const set = (patch: object) => act('settings:update', patch);
  return (
    <LobbyShell
      startLabel="Open the notebook ✏️"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>✏️ Take turns marking a square. X always starts.</p>
          <p>🏆 Five of your marks in a row win: across, down or diagonal.</p>
          <p>{s.settings.blocked ? "🚧 Vietnamese rule: a five doesn't count if the other player has blocked both of its ends." : '🚧 Any five in a row wins, blocked or not.'}</p>
          <p>🔁 The loser starts the next sheet.</p>
        </>
      }
      settings={
        <>
          <FirstChoice label="✏️ Who is X (and starts)?" />
          <Choice label="Paper" value={s.settings.size} options={SIZES} onPick={(size) => set({ size })} render={(n) => `${n}×${n}`} />
          <Choice label="Five blocked at both ends" value={s.settings.blocked} options={[true, false]} onPick={(blocked) => set({ blocked })} render={(b) => (b ? "🇻🇳 Doesn't count" : 'Counts')} />
        </>
      }
    />
  );
}

const INK = ['#d6336c', '#1c6fd1'] as const;
const CELL = 30;
/** A little wobble per square, so no two marks look the same. */
const wobble = (i: number, n: number) => ((((i + 1) * 7919 + n * 104729) % 97) / 97 - 0.5) * 4;

function Pen({ i, mark, size, fresh }: { i: number; mark: 0 | 1; size: number; fresh: boolean }) {
  const x = (i % size) * CELL + CELL / 2;
  const y = Math.floor(i / size) * CELL + CELL / 2;
  const r = CELL * 0.31;
  const w = (n: number) => wobble(i, n);
  const reduce = useReducedMotion();
  const line = { initial: fresh && !reduce ? { pathLength: 0 } : false, animate: { pathLength: 1 }, transition: { duration: 0.22 }, fill: 'none', stroke: INK[mark], strokeWidth: 3.2, strokeLinecap: 'round' } as const;
  return mark === 0 ? (
    <g>
      <motion.path d={`M${x - r + w(1)} ${y - r + w(2)} Q${x + w(3)} ${y + w(4)} ${x + r + w(5)} ${y + r + w(6)}`} {...line} />
      <motion.path d={`M${x + r + w(7)} ${y - r + w(8)} Q${x + w(9)} ${y + w(10)} ${x - r + w(11)} ${y + r + w(12)}`} {...line} />
    </g>
  ) : (
    <motion.path d={`M${x + w(1)} ${y - r} C${x + r * 1.4} ${y - r + w(2)} ${x + r * 1.3} ${y + r + w(3)} ${x} ${y + r} C${x - r * 1.4} ${y + r + w(4)} ${x - r * 1.3} ${y - r + w(5)} ${x + 3} ${y - r - 1}`} {...line} />
  );
}

export function Sheet() {
  const { act, leave } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const touch = useIsTouch();
  const over = s.phase === 'OVER';
  const myTurn = !over && s.turn === s.mySeat;
  const myMark = s.mySeat === s.x ? 0 : 1;
  // On a phone the squares are small: the first tap pencils it in, the second confirms.
  const [pencil, setPencil] = useState<number | null>(null);
  useEffect(() => setPencil(null), [s.moves.length]);
  const { size } = s;
  const px = size * CELL;
  const last = s.moves[s.moves.length - 1];
  const line = s.outcome?.line ?? [];
  const center = (i: number) => [(i % size) * CELL + CELL / 2, Math.floor(i / size) * CELL + CELL / 2] as const;

  function tap(e: React.MouseEvent<SVGSVGElement>) {
    if (!myTurn) return;
    const b = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - b.left) / b.width) * size);
    const y = Math.floor(((e.clientY - b.top) / b.height) * size);
    const i = y * size + x;
    if (x < 0 || y < 0 || x >= size || y >= size || s.cells[i] !== null) return;
    if (touch && pencil !== i) return setPencil(i);
    void act('mark', { cell: i });
  }

  const who = (seat: 0 | 1) => {
    const p = s.players[seat];
    if (!p) return <div />;
    const mark = seat === s.x ? 0 : 1;
    const on = !over && s.turn === seat;
    return (
      <div className={`sticker flex min-w-0 items-center gap-2 px-3 py-1.5 ${seat ? 'flex-row-reverse text-right' : ''}`} style={on ? { boxShadow: `0 0 0 4px ${INK[mark]}` } : undefined}>
        <span className="font-display text-4xl font-extrabold leading-none" style={{ color: INK[mark] }}>
          {mark ? 'O' : 'X'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-extrabold">{p.id === s.you ? 'You' : p.name}</p>
          <p className="text-sm text-ink-soft">{on ? 'to play' : `${s.wins[p.id] ?? 0} won`}</p>
        </div>
        <Avatar id={p.id} size="text-2xl" />
      </div>
    );
  };

  const ready = s.readyForNext.includes(me.id);
  const w = s.outcome?.winner;
  return (
    <main className={`mx-auto flex w-full flex-1 flex-col gap-3 [@media(max-height:520px)]:max-w-[calc(100dvh-1rem)] ${over ? 'sm:max-w-[min(100%,max(26rem,calc(100dvh-24rem)))]' : 'sm:max-w-[min(100%,calc(100dvh-11rem))]'}`}>
      <div className="grid grid-cols-2 gap-3">
        {who(0)}
        {who(1)}
      </div>
      {over && (
        <section className="sticker flex flex-col gap-3 p-4">
          <p className="text-center font-display text-2xl font-extrabold">{w === null ? '🤝 The paper is full: a draw!' : w === s.mySeat ? '🏆 Five in a row! You win!' : `🏆 ${partner?.name ?? 'Your partner'} got five in a row!`}</p>
          <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
            {ready ? `Waiting for ${partner?.name ?? '…'}…` : '✏️ New sheet'}
          </button>
          <div className="flex gap-3">
            <button
              className="btn btn-ghost flex-1"
              onClick={async () => {
                await leave();
                navigate('/caro');
              }}
            >
              🏠 Leave
            </button>
            {me.isHost && (
              <button className="btn btn-sky flex-1" onClick={() => act('game:rematch')}>
                ⚙️ Settings
              </button>
            )}
          </div>
        </section>
      )}
      <div className="overflow-hidden rounded-xl border-[3px] border-line shadow-[4px_4px_0_var(--line)]">
        <svg viewBox={`0 0 ${px} ${px}`} className={`block w-full touch-manipulation select-none bg-[#fdfbf3] ${myTurn ? 'cursor-pointer' : ''}`} onClick={tap} role="img" aria-label={`The sheet: ${s.moves.length} marks so far`}>
          {Array.from({ length: size + 1 }, (_, i) => (
            <g key={i} stroke={i % 5 ? '#b9d3ea' : '#86b2d6'} strokeWidth={i % 5 ? 1 : 1.5}>
              <path d={`M${i * CELL} 0V${px}`} />
              <path d={`M0 ${i * CELL}H${px}`} />
            </g>
          ))}
          <path d={`M${CELL * 2} 0V${px}`} stroke="#ef9aa8" strokeWidth={2} />
          {last !== undefined && !line.length && <rect x={(last % size) * CELL + 1.5} y={Math.floor(last / size) * CELL + 1.5} width={CELL - 3} height={CELL - 3} rx={5} fill="#ffe58a" opacity={0.75} />}
          {s.moves.map((i) => (
            <Pen key={i} i={i} mark={s.cells[i]!} size={size} fresh={i === last} />
          ))}
          {pencil !== null && (
            <g opacity={0.45}>
              <rect x={(pencil % size) * CELL} y={Math.floor(pencil / size) * CELL} width={CELL} height={CELL} fill="#ffd166" />
              <Pen i={pencil} mark={myMark} size={size} fresh={false} />
            </g>
          )}
          {line.length > 0 && <motion.path d={`M${center(line[0]!).join(' ')}L${center(line[line.length - 1]!).join(' ')}`} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.25 }} stroke={INK[s.cells[line[0]!]!]} strokeWidth={7} strokeLinecap="round" opacity={0.6} />}
        </svg>
      </div>
      {!over && (
        <p className="text-center font-display font-bold text-ink-soft">{myTurn ? (pencil !== null ? 'Tap it again to ink it in' : touch ? 'Your turn: tap a square' : 'Your turn') : `${partner?.name ?? 'Your partner'} is thinking…`}</p>
      )}
    </main>
  );
}
