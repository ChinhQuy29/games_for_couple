import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { FLEETS, cellsOf, fits, randomFleet, validFleet, type Ship, type Shot, type Size } from '../shared';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice, FirstChoice } = kit;

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  const set = (patch: object) => act('settings:update', patch);
  return (
    <LobbyShell
      startLabel="Run the bath 🛁"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>🦆 Hide your toys in your tub. Your partner can't see them.</p>
          <p>💦 Take turns splashing a square in <b>their</b> tub. You'll see whether you hit something.</p>
          <p>{s.settings.again ? '🎯 A hit lets you splash again.' : '🎯 One splash each, hit or miss.'}</p>
          <p>🫧 Hit every square of a toy to sink it. Sink them all to win.</p>
        </>
      }
      settings={
        <>
          <FirstChoice label="💦 Who splashes first?" />
          <Choice label="Tub" value={s.settings.size} options={[8, 10] as const} onPick={(size) => set({ size })} render={(n) => `${n}×${n} (${FLEETS[n].length} toys)`} />
          <Choice label="After a hit" value={s.settings.again} options={[true, false]} onPick={(again) => set({ again })} render={(a) => (a ? '🎯 Splash again' : '🔁 Always take turns')} />
        </>
      }
    />
  );
}

const INK = '#2b2140';

/** A bath toy, drawn lying across: 10 units per square. */
function Toy({ ship, color, sunk }: { ship: Ship; color: string; sunk?: boolean }) {
  const { x, y, len, tall } = ship;
  const L = len * 10;
  const line = { stroke: INK, strokeWidth: 0.7, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
  const eye = (cx: number, cy: number) => (
    <g>
      <circle cx={cx} cy={cy} r={1.15} fill="#fff" stroke={INK} strokeWidth={0.4} />
      <circle cx={cx + 0.3} cy={cy} r={0.6} fill={INK} />
    </g>
  );
  return (
    <g transform={`translate(${x * 10} ${y * 10})${tall ? ' translate(10 0) rotate(90)' : ''}`} opacity={sunk ? 0.45 : 1}>
      {len === 2 && (
        <>
          <path d="M1.5 5 Q2 8.8 8 8.8 H12 Q17 8.8 17 4.8 Q14 4 12 5.4 Q6 6.6 1.5 5Z" fill="#ffd23f" {...line} />
          <circle cx={14.3} cy={3.6} r={2.8} fill="#ffd23f" {...line} />
          <path d="M16.6 3.2 L19.3 4 L16.6 4.9Z" fill="#ff8c42" {...line} />
          <path d="M5 6.6 Q8 4.6 10.4 7" fill="none" {...line} />
          {eye(14.9, 3)}
        </>
      )}
      {len === 3 && (
        <>
          <rect x={1.2} y={3.4} width={L - 4} height={5.4} rx={2.7} fill={color} {...line} />
          <path d={`M11 3.4 V1.6 H17 V3.4Z`} fill={color} {...line} />
          <path d="M15 1.6 V0.7 H17" fill="none" {...line} />
          {[7, 13, 19].map((c) => (
            <circle key={c} cx={c} cy={6.1} r={1.4} fill="#d9f5ff" {...line} />
          ))}
          <path d={`M${L - 2.8} 6.1 L${L - 0.8} 3.8 V8.4Z`} fill="#ffd166" {...line} />
        </>
      )}
      {len === 4 && (
        <>
          <path d={`M0.8 6.4 Q6 3.6 12 4 H26 Q28 2.2 30.4 3 Q32 4 39 4.4 V6 Q33 8.6 26 8.4 H12 Q5 8.6 0.8 6.4Z`} fill="#5fbf77" {...line} />
          {[11, 15, 19, 23].map((c) => (
            <path key={c} d={`M${c - 1.6} 4 L${c} 2.2 L${c + 1.6} 4Z`} fill="#3f9c5a" {...line} />
          ))}
          <path d="M31 6.4 H39" fill="none" {...line} strokeDasharray="1 0.8" />
          {eye(29, 4.2)}
        </>
      )}
      {len === 5 && (
        <>
          <path d={`M1 4.6 H${L - 1} Q${L - 3} 9 ${L - 8} 9 H8 Q3 9 1 4.6Z`} fill={color} {...line} />
          <rect x={10} y={2.2} width={26} height={2.6} rx={0.6} fill="#fff" {...line} />
          {[15, 22, 29].map((c) => (
            <path key={c} d={`M${c - 1.4} 2.2 V0.5 H${c + 1.4} V2.2Z`} fill="#ff6b6b" {...line} />
          ))}
          {[9, 15, 21, 27, 33, 39].map((c) => (
            <circle key={c} cx={c} cy={6.6} r={0.9} fill="#d9f5ff" stroke={INK} strokeWidth={0.4} />
          ))}
        </>
      )}
    </g>
  );
}

/** The water with whatever is in it. `onCell` makes it tappable. */
function Tub({
  size,
  ships,
  shots,
  color,
  sunk,
  last,
  onCell,
  label,
  children,
  svgRef,
  ...events
}: {
  size: Size;
  ships: Ship[];
  shots: Shot[];
  color: string;
  sunk?: (s: Ship) => boolean;
  last?: number | null;
  onCell?: (i: number) => void;
  label: string;
  children?: React.ReactNode;
  svgRef?: React.Ref<SVGSVGElement>;
} & Pick<React.SVGProps<SVGSVGElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'style'>) {
  const reduce = useReducedMotion();
  const px = size * 10;
  return (
    <svg ref={svgRef} viewBox={`-2 -2 ${px + 4} ${px + 4}`} className="block w-full select-none rounded-[18px] border-[3px] border-line bg-white shadow-[4px_4px_0_var(--line)]" role="group" aria-label={label} {...events}>
      <rect x={-0.6} y={-0.6} width={px + 1.2} height={px + 1.2} rx={2.5} fill="#8fdcf0" stroke="#5fbcd6" strokeWidth={0.8} />
      {Array.from({ length: size * size }, (_, i) => {
        const x = (i % size) * 10;
        const y = Math.floor(i / size) * 10;
        const open = !!onCell && !shots[i];
        return (
          <rect
            key={i}
            x={x + 0.35}
            y={y + 0.35}
            width={9.3}
            height={9.3}
            rx={1.6}
            fill={((i % size) + Math.floor(i / size)) % 2 ? '#7fd3ea' : '#94dff2'}
            className={open ? 'cursor-pointer hover:fill-[#ffe58a] focus-visible:fill-[#ffe58a]' : ''}
            onClick={open ? () => onCell(i) : undefined}
            onKeyDown={open ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onCell(i)) : undefined}
            role={open ? 'button' : undefined}
            tabIndex={open ? 0 : undefined}
            aria-label={open ? `Splash column ${(i % size) + 1}, row ${Math.floor(i / size) + 1}` : undefined}
          />
        );
      })}
      <g className="pointer-events-none">
        {ships.map((s, i) => (
          <Toy key={i} ship={s} color={color} sunk={sunk?.(s)} />
        ))}
      </g>
      <g className="pointer-events-none">
        {shots.map((v, i) => {
          if (!v) return null;
          const x = (i % size) * 10 + 5;
          const y = Math.floor(i / size) * 10 + 5;
          return (
            <motion.g key={i} initial={i === last && !reduce ? { scale: 2.4, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 20 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
              {v === 1 ? (
                <g fill="#fff" stroke="#4aa9c4" strokeWidth={0.5}>
                  <circle cx={x - 1.3} cy={y + 0.6} r={1.9} />
                  <circle cx={x + 1.5} cy={y + 1} r={1.4} />
                  <circle cx={x + 0.5} cy={y - 1.6} r={1.2} />
                </g>
              ) : (
                <path
                  d={Array.from({ length: 16 }, (_, k) => `${k ? 'L' : 'M'}${x + Math.cos((k / 16) * Math.PI * 2) * (k % 2 ? 2.1 : 4.1)} ${y + Math.sin((k / 16) * Math.PI * 2) * (k % 2 ? 2.1 : 4.1)}`).join('') + 'Z'}
                  fill="#ff4f6d"
                  stroke={INK}
                  strokeWidth={0.6}
                  strokeLinejoin="round"
                />
              )}
              {i === last && <rect x={x - 4.6} y={y - 4.6} width={9.2} height={9.2} rx={1.6} fill="none" stroke="#ffd166" strokeWidth={1.1} />}
            </motion.g>
          );
        })}
      </g>
      {children}
    </svg>
  );
}

export function Place() {
  const { act } = useGame();
  const { s, partner } = useRoom();
  const [fleet, setFleet] = useState<Ship[]>(s.myFleet);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; dx: number; dy: number; moved: boolean } | null>(null);
  const ready = s.placed[s.mySeat];
  const shown = ready ? s.myFleet : fleet;
  const ok = validFleet(shown, s.size);
  const clash = new Set<number>();
  const seen = new Map<number, number>();
  shown.forEach((ship, i) =>
    cellsOf(ship, s.size).forEach((c) => {
      const o = seen.get(c);
      if (o !== undefined) clash.add(c);
      seen.set(c, i);
    }),
  );

  const cell = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    const span = s.size * 10 + 4;
    return { x: ((e.clientX - b.left) / b.width) * (span / 10) - 0.2, y: ((e.clientY - b.top) / b.height) * (span / 10) - 0.2 };
  };
  const move = (i: number, to: Partial<Ship>) =>
    setFleet((f) =>
      f.map((ship, k) => {
        if (k !== i) return ship;
        const n = { ...ship, ...to };
        // Keep it in the tub.
        n.x = Math.max(0, Math.min(s.size - (n.tall ? 1 : n.len), n.x));
        n.y = Math.max(0, Math.min(s.size - (n.tall ? n.len : 1), n.y));
        return fits(n, s.size) ? n : ship;
      }),
    );

  return (
    <main className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-15rem),40rem)] flex-1 flex-col gap-3 max-sm:max-w-full [@media(max-height:520px)]:max-w-[calc(100dvh-5rem)]">
      <h1 className="text-center font-display text-2xl font-extrabold">🦆 Hide your toys</h1>
      <p className="text-center text-sm font-semibold text-ink-soft">{ready ? `Waiting for ${partner?.name ?? 'your partner'} to finish hiding…` : 'Drag a toy to move it. Tap it to turn it.'}</p>
      <Tub
        svgRef={svg}
        size={s.size}
        ships={shown}
        shots={[]}
        color={PLAYER_COLORS[s.mySeat]}
        label="Your tub"
        style={{ touchAction: 'none', cursor: ready ? undefined : 'grab' }}
        onPointerDown={(e) => {
          if (ready) return;
          const p = cell(e);
          // The last one drawn is on top.
          const i = fleet.map((ship) => cellsOf(ship, s.size).includes(Math.floor(p.y) * s.size + Math.floor(p.x))).lastIndexOf(true);
          if (i < 0 || p.x < 0 || p.y < 0 || p.x >= s.size) return;
          drag.current = { i, dx: Math.floor(p.x) - fleet[i]!.x, dy: Math.floor(p.y) - fleet[i]!.y, moved: false };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Only keeps the drag going outside the tub.
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const p = cell(e);
          const x = Math.floor(p.x) - d.dx;
          const y = Math.floor(p.y) - d.dy;
          if (x === fleet[d.i]!.x && y === fleet[d.i]!.y) return;
          d.moved = true;
          move(d.i, { x, y });
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) move(d.i, { tall: !fleet[d.i]!.tall });
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        {[...clash].map((c) => (
          <rect key={c} x={(c % s.size) * 10} y={Math.floor(c / s.size) * 10} width={10} height={10} rx={1.6} fill="#ff4f4f" opacity={0.55} className="pointer-events-none" />
        ))}
      </Tub>
      <div className="flex gap-3">
        <button className="btn btn-ghost" disabled={ready} onClick={() => setFleet(randomFleet(s.size, Math.random))}>
          🎲 Shuffle
        </button>
        <button className="btn btn-pink flex-1" disabled={ready || !ok} onClick={() => act('place', { fleet })}>
          {ready ? 'Hidden! 🫧' : ok ? 'Ready! 🫧' : 'Two toys overlap'}
        </button>
      </div>
    </main>
  );
}

export function Battle() {
  const { act, leave } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const over = s.phase === 'OVER';
  const myTurn = !over && s.turn === s.mySeat;
  const name = partner?.name ?? 'Your partner';
  const count = FLEETS[s.size].length;
  const ready = s.readyForNext.includes(me.id);
  const l = s.last;
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!l) return setNote('');
    const mine = l.by === s.mySeat;
    setNote(l.sunk ? (mine ? '🫧 You sank a toy!' : `🫧 ${name} sank one of yours!`) : l.hit ? (mine ? '🎯 A hit!' : `🎯 ${name} hit something!`) : mine ? '💦 Just water.' : `💦 ${name} missed.`);
  }, [l, s.mySeat, name]);
  const sunkOnMe = (ship: Ship) => cellsOf(ship, s.size).every((c) => s.onMe[c] === 2);
  const sunkOnThem = (ship: Ship) => cellsOf(ship, s.size).every((c) => s.onThem[c] === 2);
  const them = (1 - s.mySeat) as 0 | 1;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3">
      {over ? (
        <section className="sticker mx-auto flex w-full max-w-xl flex-col gap-3 p-4">
          <p className="text-center font-display text-2xl font-extrabold sm:text-3xl">{s.winner === s.mySeat ? '🏆 You rule the tub!' : `🏆 ${name} rules the tub!`}</p>
          <p className="text-center font-semibold text-ink-soft">{s.players.map((p) => `${p.name} ${s.wins[p.id] ?? 0}`).join(' – ')}</p>
          <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
            {ready ? `Waiting for ${name}…` : '🛁 Another bath'}
          </button>
          <div className="flex gap-3">
            <button
              className="btn btn-ghost flex-1"
              onClick={async () => {
                await leave();
                navigate('/tub');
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
      ) : (
        <div className="text-center">
          <p className={`sticker mx-auto inline-block px-5 py-1.5 font-display text-xl font-extrabold ${myTurn ? '!bg-yellow text-on-accent' : ''}`}>{myTurn ? 'Your turn: splash their tub!' : `${name} is aiming…`}</p>
          <p className="mt-1 h-6 font-display font-bold text-ink-soft" role="status">
            {note}
          </p>
        </div>
      )}
      <div className="mx-auto grid w-full items-start gap-4 sm:max-w-[min(100%,calc((100dvh-13rem)*1.75))] sm:grid-cols-[1.35fr_1fr]">
        <section>
          <h2 className="mb-1 flex justify-between font-display font-extrabold" style={{ color: PLAYER_COLORS[them] }}>
            <span>{name}'s tub</span>
            <span>
              🫧 {s.theirSunk}/{count}
            </span>
          </h2>
          <Tub size={s.size} ships={s.theirFleet} shots={s.onThem} color={PLAYER_COLORS[them]} sunk={sunkOnThem} last={l?.by === s.mySeat ? l.cell : null} onCell={myTurn ? (c) => void act('fire', { cell: c }) : undefined} label={`${name}'s tub`} />
        </section>
        <section className="mx-auto w-full max-sm:max-w-[14rem]">
          <h2 className="mb-1 flex justify-between font-display font-extrabold" style={{ color: PLAYER_COLORS[s.mySeat] }}>
            <span>Your tub</span>
            <span>
              🫧 {s.mySunk}/{count}
            </span>
          </h2>
          <Tub size={s.size} ships={s.myFleet} shots={s.onMe} color={PLAYER_COLORS[s.mySeat]} sunk={sunkOnMe} last={l && l.by !== s.mySeat ? l.cell : null} label="Your tub" />
        </section>
      </div>
    </main>
  );
}
