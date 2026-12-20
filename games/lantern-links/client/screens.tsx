import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { BOARDS, FACES, RULES, type BoardSize, type Point, type Tile } from '../shared';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice, Scores } = kit;

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  const set = (patch: object) => act('settings:update', patch);
  const label: Record<BoardSize, string> = { small: 'Small', normal: 'Normal', big: 'Big' };
  return (
    <LobbyShell
      startLabel="Light the lanterns 🏮"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>🏮 Tap two tiles with the same picture to link them. The line between them may turn at most <b>twice</b> and can't cross other tiles. It may run around the outside.</p>
          <p>⚡ You both play on the same board at once: whoever links a pair first gets it ({RULES.pair} points).</p>
          <p>🔥 Pairs within {RULES.quickMs / 1000} seconds of each other build a streak, worth more each time.</p>
          <p>🔒 Two that don't link lock you out for a moment. 💡 You have {RULES.hints} hints, for {RULES.hintCost} points each.</p>
          <p>🔀 If nothing can be linked, the board mixes itself.</p>
        </>
      }
      settings={
        <>
          <Choice label="Board" value={s.settings.size} options={['small', 'normal', 'big'] as const} onPick={(size) => set({ size })} render={(b) => `${label[b]} (${(BOARDS[b][0] * BOARDS[b][1]) / 2} pairs)`} />
          <Choice label="After each pair" value={s.settings.slide} options={[false, true]} onPick={(slide) => set({ slide })} render={(v) => (v ? '🌊 Tiles slide into the gap' : '🪨 Tiles stay put')} />
        </>
      }
    />
  );
}

/** Upright phones show the board turned on its side, so the tiles stay big enough to tap. */
function useUpright() {
  const q = '(max-width: 700px) and (orientation: portrait)';
  const [up, setUp] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setUp(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return up;
}

const LANE = 0.55;

export function Board() {
  const { act, leave, clockOffset } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const turned = useUpright();
  const [sel, setSel] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number[]>([]);
  const [shown, setShown] = useState<number[]>([]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const over = s.phase === 'OVER';
  const at = now + clockOffset;
  const countdown = Math.ceil((s.startsAt - at) / 1000);
  const lock = s.myLockUntil - at;

  // Links are drawn for a moment after they arrive here.
  const seen = useRef(s.links.at(-1)?.id ?? 0);
  const [drawn, setDrawn] = useState<{ id: number; until: number }[]>([]);
  useEffect(() => {
    const fresh = s.links.filter((l) => l.id > seen.current);
    if (!fresh.length) return;
    seen.current = fresh.at(-1)!.id;
    setDrawn((d) => [...d.filter((x) => x.until > Date.now()), ...fresh.map((l) => ({ id: l.id, until: Date.now() + 900 }))]);
  }, [s.links]);
  const live = s.links.filter((l) => drawn.some((d) => d.id === l.id && d.until > now));

  // A tile the other one took first can't stay selected.
  useEffect(() => {
    if (sel !== null && !s.cells.some((t) => t?.id === sel)) setSel(null);
    setShown((h) => (h.every((id) => s.cells.some((t) => t?.id === id)) ? h : []));
  }, [s.cells, sel]);

  async function tap(t: Tile) {
    if (countdown > 0 || lock > 0 || over) return;
    if (sel === null) return setSel(t.id);
    if (sel === t.id) return setSel(null);
    const first = s.cells.find((c) => c?.id === sel);
    // A different picture is just a change of mind.
    if (first?.face !== t.face) return setSel(t.id);
    setSel(null);
    const r = await act<{ result: 'linked' | 'late' | 'wrong' }>('link', { a: sel, b: t.id });
    if (r.ok && r.result === 'wrong') {
      setWrong([sel, t.id]);
      setTimeout(() => setWrong([]), 500);
    }
  }
  async function hint() {
    const r = await act<{ pair: [number, number] }>('hint');
    if (r.ok) setShown(r.pair);
  }

  const cols = turned ? s.h : s.w;
  const rows = turned ? s.w : s.h;
  const W = cols + LANE * 2;
  const H = rows + LANE * 2;
  const lane = (c: number, n: number) => (c < 0 ? LANE / 2 : c >= n ? n + LANE * 1.5 : c + LANE + 0.5);
  const place = ([x, y]: Point): Point => (turned ? [lane(y, s.h), lane(x, s.w)] : [lane(x, s.w), lane(y, s.h)]);

  const ready = s.readyForNext.includes(me.id);
  const [a, b] = s.scores;
  const winner = a === b ? null : a > b ? 0 : 1;
  const scores = Object.fromEntries(s.players.map((p, i) => [p.id, s.scores[i as 0 | 1]]));
  const left = s.cells.filter(Boolean).length / 2;

  return (
    <main className="mx-auto flex w-full flex-1 flex-col gap-3">
      <Scores
        scores={scores}
        extra={(id) => {
          const n = s.combos[s.players.findIndex((p) => p.id === id) as 0 | 1];
          return n > 1 && !over ? <span className="text-sm font-extrabold">🔥×{n}</span> : null;
        }}
      />
      {over ? (
        <section className="sticker mx-auto flex w-full max-w-xl flex-col gap-3 p-5">
          <p className="text-center font-display text-3xl font-extrabold">{winner === null ? '🤝 All even!' : winner === s.mySeat ? '🏆 Sharp eyes! You win!' : `🏆 ${partner?.name ?? 'Your partner'} wins!`}</p>
          <div className="grid grid-cols-2 gap-3 text-center font-semibold">
            {s.players.map((p, i) => (
              <div key={p.id}>
                <p className="font-display text-lg font-extrabold" style={{ color: PLAYER_COLORS[i] }}>
                  {p.name} {'👑'.repeat(Math.min(5, s.wins[p.id] ?? 0))}
                </p>
                <p>🏮 {s.pairs[i as 0 | 1]} pairs</p>
                <p>🔥 {s.best[i as 0 | 1]} in a row</p>
              </div>
            ))}
          </div>
          <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
            {ready ? `Waiting for ${partner?.name ?? '…'}…` : '🏮 New board'}
          </button>
          <div className="flex gap-3">
            <button
              className="btn btn-ghost flex-1"
              onClick={async () => {
                await leave();
                navigate('/links');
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
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="font-display font-extrabold text-ink-soft">
              {left} pair{left === 1 ? '' : 's'} left{s.shuffles ? ` · 🔀 ${s.shuffles}` : ''}
            </p>
            {lock > 0 && <p className="font-display font-extrabold text-pink">🔒 {(lock / 1000).toFixed(1)}s</p>}
            <button className="btn btn-ghost !min-h-0 !px-4 !py-1 !text-base" disabled={!s.myHints || countdown > 0} onClick={hint}>
              💡 {s.myHints}
            </button>
          </div>
          <div className="relative mx-auto w-full rounded-2xl border-[3px] border-line bg-[#7c2d3a]" style={{ aspectRatio: `${W} / ${H}`, maxWidth: `calc((100dvh - 13rem) * ${W / H})` }}>
            {s.cells.map((t, i) => {
              if (!t) return null;
              const [x, y] = place([i % s.w, Math.floor(i / s.w)]);
              const on = sel === t.id;
              const tip = shown.includes(t.id);
              return (
                <button
                  key={t.id}
                  aria-label={`${FACES[t.face]} column ${(i % s.w) + 1} row ${Math.floor(i / s.w) + 1}`}
                  aria-pressed={on}
                  onClick={() => void tap(t)}
                  className={`absolute touch-manipulation p-[0.2%] ${on ? 'z-10' : ''}`}
                  style={{ left: `${((x - 0.5) / W) * 100}%`, top: `${((y - 0.5) / H) * 100}%`, width: `${100 / W}%`, height: `${100 / H}%`, transition: reduce ? undefined : 'left 200ms, top 200ms' }}
                >
                  <span
                    className={`flex h-full w-full items-center justify-center rounded-[18%] border-2 [container-type:size] ${wrong.includes(t.id) ? 'border-[#ff4f4f] bg-[#ffd0d0]' : on ? 'scale-110 border-line bg-yellow' : tip ? 'animate-pulse border-[#ffd166] bg-[#fff3b0]' : 'border-[#4a1822] bg-[#fff6e3] hover:bg-white'} shadow-[0_2px_0_#4a1822]`}
                  >
                    <span className="select-none text-[68cqmin] leading-none">{FACES[t.face]}</span>
                  </span>
                </button>
              );
            })}
            <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 z-20 h-full w-full">
              {live.map((l) => {
                const pts = l.path.map(place);
                const [mx, ey] = pts[Math.floor(pts.length / 2)]!;
                const ex = Math.max(0.7, Math.min(W - 0.7, mx));
                return (
                  <g key={l.id}>
                    <motion.polyline points={pts.map((p) => p.join()).join(' ')} fill="none" stroke="#fff6e3" strokeWidth={0.22} strokeLinejoin="round" strokeLinecap="round" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.85 }} />
                    <motion.polyline points={pts.map((p) => p.join()).join(' ')} fill="none" stroke={PLAYER_COLORS[l.by]} strokeWidth={0.12} strokeLinejoin="round" strokeLinecap="round" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.85 }} />
                    {[pts[0]!, pts.at(-1)!].map(([x, y], n) => (
                      <motion.text key={n} x={x} y={y + 0.22} textAnchor="middle" fontSize={0.62} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.6 }}>
                        {FACES[l.face]}
                      </motion.text>
                    ))}
                    <motion.text x={ex} textAnchor="middle" fontSize={0.6} fontWeight={800} fill="#fff" stroke="#2b2140" strokeWidth={0.12} paintOrder="stroke" initial={{ opacity: 1, y: ey }} animate={{ opacity: 0, y: ey - 0.6 }} transition={{ duration: 0.85 }}>
                      +{l.points}
                    </motion.text>
                  </g>
                );
              })}
            </svg>
            {countdown > 0 && (
              <div className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-[#7c2d3a]/90">
                <motion.p key={countdown} initial={reduce ? false : { scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-8xl font-extrabold text-white">
                  {countdown}
                </motion.p>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  );
}
