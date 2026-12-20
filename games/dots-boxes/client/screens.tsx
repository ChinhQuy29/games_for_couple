import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { SIZES, across, countOf, lineAt, upright, winnerOf } from '../shared';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice, FirstChoice, Avatar } = kit;

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  return (
    <LobbyShell
      startLabel="Sharpen the pencils 🔲"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>✏️ Take turns drawing a line between two neighboring dots.</p>
          <p>🔲 Draw the fourth side of a box and it's yours, and you <b>go again</b>.</p>
          <p>🏆 Most boxes when the paper is full wins.</p>
          <p>🤫 A tip: don't be the one who draws a box's third side.</p>
        </>
      }
      settings={
        <>
          <FirstChoice label="✏️ Who starts?" />
          <Choice label="Paper" value={s.settings.size} options={SIZES} onPick={(size) => act('settings:update', { size })} render={(n) => `${n}×${n} (${n * n} boxes)`} />
        </>
      }
    />
  );
}

const GAP = 40;
const PAD = 16;
/** A slightly shaky pencil line. */
const shaky = (i: number, n: number) => ((((i + 3) * 7907 + n * 10007) % 89) / 89 - 0.5) * 3.4;

export function Sheet() {
  const { act, leave } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const over = s.phase === 'OVER';
  const myTurn = !over && s.turn === s.mySeat;
  const { n } = s;
  const px = n * GAP + PAD * 2;
  const counts = countOf(s.boxes);
  const name = partner?.name ?? 'Your partner';

  /** The undrawn line nearest to the pointer, if it's close. */
  const near = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>): number | null => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = (((e.clientX - b.left) / b.width) * px - PAD) / GAP;
    const y = (((e.clientY - b.top) / b.height) * px - PAD) / GAP;
    const fx = Math.floor(Math.max(0, Math.min(n - 0.001, x)));
    const fy = Math.floor(Math.max(0, Math.min(n - 0.001, y)));
    const all = [
      { i: across(n, fx, fy), d: Math.abs(y - fy) },
      { i: across(n, fx, fy + 1), d: Math.abs(y - fy - 1) },
      { i: upright(n, fx, fy), d: Math.abs(x - fx) },
      { i: upright(n, fx + 1, fy), d: Math.abs(x - fx - 1) },
    ].sort((p, q) => p.d - q.d);
    const best = all[0]!;
    return best.d < 0.36 && s.lines[best.i] === null ? best.i : null;
  };

  const path = (i: number) => {
    const l = lineAt(n, i);
    const x1 = PAD + l.x * GAP;
    const y1 = PAD + l.y * GAP;
    const x2 = x1 + (l.tall ? 0 : GAP);
    const y2 = y1 + (l.tall ? GAP : 0);
    return `M${x1} ${y1} Q${(x1 + x2) / 2 + shaky(i, 1)} ${(y1 + y2) / 2 + shaky(i, 2)} ${x2} ${y2}`;
  };

  const panel = (seat: 0 | 1) => {
    const p = s.players[seat];
    if (!p) return <div />;
    const on = !over && s.turn === seat;
    return (
      <div className={`sticker flex min-w-0 items-center gap-2 px-3 py-1.5 ${seat ? 'flex-row-reverse text-right' : ''}`} style={on ? { boxShadow: `0 0 0 4px ${PLAYER_COLORS[seat]}` } : undefined}>
        <Avatar id={p.id} size="text-3xl" />
        <p className="min-w-0 flex-1 truncate font-display font-extrabold" style={{ color: PLAYER_COLORS[seat] }}>
          {p.id === s.you ? 'You' : p.name} {'👑'.repeat(Math.min(5, s.wins[p.id] ?? 0))}
        </p>
        <motion.p key={counts[seat]} initial={reduce ? false : { scale: 1.5 }} animate={{ scale: 1 }} className="font-display text-3xl font-extrabold">
          {counts[seat]}
        </motion.p>
      </div>
    );
  };

  const ready = s.readyForNext.includes(me.id);
  const w = over ? winnerOf(s.boxes) : null;
  return (
    <main className={`mx-auto flex w-full flex-1 flex-col gap-3 [@media(max-height:520px)]:max-w-[calc(100dvh-1rem)] ${over ? 'sm:max-w-[min(100%,max(26rem,calc(100dvh-24rem)))]' : 'sm:max-w-[min(100%,calc(100dvh-11rem))]'}`}>
      <div className="grid grid-cols-2 gap-3">
        {panel(0)}
        {panel(1)}
      </div>
      {over && (
        <section className="sticker flex flex-col gap-3 p-4">
          <p className="text-center font-display text-2xl font-extrabold">{w === null ? '🤝 Shared fairly: a tie!' : w === s.mySeat ? '🏆 Boxed in! You win!' : `🏆 ${name} wins!`}</p>
          <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
            {ready ? `Waiting for ${name}…` : '🔲 New paper'}
          </button>
          <div className="flex gap-3">
            <button
              className="btn btn-ghost flex-1"
              onClick={async () => {
                await leave();
                navigate('/dots');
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
        <svg
          viewBox={`0 0 ${px} ${px}`}
          className={`block w-full touch-manipulation select-none bg-[#fdfbf3] ${myTurn && hover !== null ? 'cursor-pointer' : ''}`}
          role="img"
          aria-label={`The paper: ${s.lines.filter((l) => l !== null).length} of ${s.lines.length} lines drawn`}
          onPointerMove={(e) => setHover(myTurn && e.pointerType === 'mouse' ? near(e) : null)}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const i = myTurn ? near(e) : null;
            setHover(null);
            if (i !== null) void act('draw', { line: i });
          }}
        >
          {/* Ruled paper */}
          {Array.from({ length: Math.ceil(px / 14) }, (_, i) => (
            <path key={i} d={`M0 ${i * 14}H${px}`} stroke="#dbe9f4" strokeWidth={0.8} />
          ))}
          {s.boxes.map((b, i) => {
            if (b === null) return null;
            const x = PAD + (i % n) * GAP;
            const y = PAD + Math.floor(i / n) * GAP;
            return (
              <motion.g key={i} initial={reduce ? false : { scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                <rect x={x + 3} y={y + 3} width={GAP - 6} height={GAP - 6} rx={4} fill={PLAYER_COLORS[b]} opacity={0.28} />
                {/* Scribbled in, like with a colored pencil */}
                <path d={Array.from({ length: 6 }, (_, k) => `${k ? 'L' : 'M'}${x + (k % 2 ? GAP - 6 : 6)} ${y + 6 + k * 5.4 + shaky(i, k)}`).join('')} fill="none" stroke={PLAYER_COLORS[b]} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" opacity={0.5} />
                <text x={x + GAP / 2} y={y + GAP / 2 + 6.5} textAnchor="middle" fontSize={19} fontWeight={800} fill="#2b2140">
                  {(s.players[b]?.name ?? '?').slice(0, 1).toUpperCase()}
                </text>
              </motion.g>
            );
          })}
          {hover !== null && <path d={path(hover)} stroke={PLAYER_COLORS[s.mySeat]} strokeWidth={5} strokeLinecap="round" opacity={0.35} fill="none" />}
          {s.lines.map((l, i) => l !== null && <motion.path key={i} d={path(i)} fill="none" stroke={PLAYER_COLORS[l]} strokeWidth={i === s.last ? 6 : 4} strokeLinecap="round" initial={i === s.last && !reduce ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.2 }} />)}
          {Array.from({ length: (n + 1) ** 2 }, (_, i) => (
            <circle key={i} cx={PAD + (i % (n + 1)) * GAP} cy={PAD + Math.floor(i / (n + 1)) * GAP} r={3.6} fill="#2b2140" />
          ))}
        </svg>
      </div>
      {!over && <p className="text-center font-display font-bold text-ink-soft">{myTurn ? 'Your turn: draw a line' : `${name} is thinking…`}</p>}
    </main>
  );
}
