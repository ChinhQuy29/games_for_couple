import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { FULL, QUAN_WORTH, RING, isQuan, sideOf, type Square, type Step } from '../shared';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice, FirstChoice, Avatar } = kit;

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  return (
    <LobbyShell
      startLabel="Lay out the stones 🪨"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>🪨 The five squares in front of you are yours. Each holds five small stones (dân, 1 point). The big stones at the ends are the mandarins (quan, {QUAN_WORTH} points).</p>
          <p>👐 On your turn, pick up all the stones in one of your squares and sow them one by one, left or right. If the next square has stones, pick those up and keep sowing.</p>
          <p>✨ If the next square is <b>empty</b> and the one after it isn't, you take everything there. Another gap after that? Take again!</p>
          <p>✋ Your turn ends at a mandarin's square, or at two empty squares in a row.</p>
          <p>🌾 All your squares empty? You put one stone back in each, from what you've won (or on credit).</p>
          <p>🏁 When both ends are bare, each takes home the stones left on their side. Most points win.</p>
        </>
      }
      settings={
        <>
          <FirstChoice label="🪨 Who goes first?" />
          <Choice label={`Young mandarin (quan non): fewer than ${FULL} small stones beside it`} value={s.settings.young} options={[true, false]} onPick={(young) => act('settings:update', { young })} render={(y) => (y ? "Can't be taken yet" : 'Can be taken')} />
        </>
      }
    />
  );
}

interface View {
  board: Square[];
  scores: [number, number];
  /** The hand: where it is, and how many stones it holds. */
  hand: { i: number; n: number } | null;
  taken: { i: number; text: string } | null;
}

/** Acts out each move step by step, then catches up with the real state. */
function useActedOut(): { view: View; busy: boolean } {
  const { s } = useRoom();
  const reduce = useReducedMotion();
  const [acting, setActing] = useState<View | null>(null);
  const seen = useRef(s.last?.n ?? 0);
  const last = s.last;
  useEffect(() => {
    if (!last || last.n === seen.current) return;
    seen.current = last.n;
    if (reduce) return;
    const board = last.before.map((q) => ({ ...q }));
    const scores: [number, number] = [...last.scores];
    let hand = 0;
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    // Long moves speed up, so nobody waits more than about ten seconds.
    const pace = Math.min(1, 10_000 / (last.steps.length * 230));
    const take = (st: Step): { view: View; wait: number } => {
      const q = board[st.i]!;
      if (st.k === 'pick') {
        hand = st.n;
        q.dan = 0;
      } else if (st.k === 'drop') {
        hand--;
        q.dan++;
      } else {
        const points = st.dan + (st.quan ? QUAN_WORTH : 0);
        scores[last.by] += points;
        q.dan = 0;
        q.quan = false;
        return { view: snap(null, { i: st.i, text: `+${points}` }), wait: 800 };
      }
      return { view: snap({ i: st.i, n: hand }, null), wait: st.k === 'pick' ? 330 : 210 };
    };
    const snap = (h: View['hand'], taken: View['taken']): View => ({ board: board.map((q) => ({ ...q })), scores: [...scores], hand: h, taken });
    const go = () => {
      const st = last.steps[n++];
      if (!st) return setActing(null);
      const r = take(st);
      setActing(r.view);
      timer = setTimeout(go, r.wait * pace);
    };
    go();
    return () => clearTimeout(timer);
  }, [last, reduce]);
  return { view: acting ?? { board: s.board, scores: s.scores, hand: null, taken: null }, busy: acting !== null };
}

// Where each square is drawn, from the bottom left, going right, around the top and back.
const CW = 100;
const LEFT = 130;
const spot = (d: number) => (d < 5 ? { x: LEFT + d * CW + 50, y: 202 } : d === 5 ? { x: 690, y: 150 } : d < 11 ? { x: LEFT + (10 - d) * CW + 50, y: 98 } : { x: 70, y: 150 });
const STONES = ['#8d99ae', '#b08968', '#a5a58d', '#9a8c98', '#7f9c96', '#c9ada7'];

function Stones({ i, q, d }: { i: number; q: Square; d: number }) {
  const { x, y } = spot(d);
  const big = isQuan(i);
  const r = q.dan > 14 ? 6.5 : 8;
  return (
    <g>
      {q.quan && (
        <g>
          <ellipse cx={x} cy={y - (q.dan ? 34 : 0)} rx={30} ry={38} fill={i === 5 ? '#c8553d' : '#588b8b'} stroke="#2b2140" strokeWidth={3} />
          <ellipse cx={x - 9} cy={y - (q.dan ? 48 : 14)} rx={8} ry={12} fill="#fff" opacity={0.3} />
        </g>
      )}
      {Array.from({ length: Math.min(q.dan, 30) }, (_, n) => {
        // A sunflower spiral: an even little heap of any size.
        const a = n * 2.4 + i;
        const k = (big ? 6.8 : 7.6) * Math.sqrt(n + 0.4) * (q.dan > 14 ? 0.95 : 1.2);
        return <ellipse key={n} cx={x + Math.cos(a) * k} cy={y + (q.quan ? 38 : 0) + Math.sin(a) * k * (big ? 1 : 0.9)} rx={r} ry={r * 0.86} fill={STONES[(n * 5 + i) % STONES.length]} stroke="#2b2140" strokeWidth={1.6} />;
      })}
    </g>
  );
}

export function Table() {
  const { act, leave } = useGame();
  const { s, me, partner } = useRoom();
  const navigate = useNavigate();
  const { view, busy } = useActedOut();
  const [picked, setPicked] = useState<number | null>(null);
  const over = s.phase === 'OVER' && !busy;
  const myTurn = s.phase === 'PLAY' && s.turn === s.mySeat && !busy;
  useEffect(() => setPicked(null), [s.turn, s.last?.n, s.phase]);
  // Each player sees their own side at the bottom.
  const toBoard = (d: number) => (s.mySeat ? (d + 6) % RING : d);

  const sow = (dir: 1 | -1) => {
    if (picked === null) return;
    setPicked(null);
    void act('move', { i: picked, dir });
  };
  useEffect(() => {
    if (picked === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') sow(1);
      else if (e.key === 'ArrowLeft') sow(-1);
      else if (e.key === 'Escape') setPicked(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const panel = (seat: 0 | 1) => {
    const p = s.players[seat];
    if (!p) return <div />;
    const on = s.phase === 'PLAY' && s.turn === seat && !busy;
    return (
      <div className="sticker flex min-w-0 items-center gap-3 px-3 py-1.5" style={on ? { boxShadow: `0 0 0 4px ${PLAYER_COLORS[seat]}` } : undefined}>
        <Avatar id={p.id} size="text-3xl" />
        <p className="min-w-0 flex-1 truncate font-display text-lg font-extrabold" style={{ color: PLAYER_COLORS[seat] }}>
          {p.id === s.you ? 'You' : p.name} <span className="text-sm">{'👑'.repeat(Math.min(5, s.wins[p.id] ?? 0))}</span>
        </p>
        {s.quans[seat] > 0 && !busy && <span title="Mandarins taken">{'🗿'.repeat(s.quans[seat])}</span>}
        <motion.p key={view.scores[seat]} initial={{ scale: 1.35 }} animate={{ scale: 1 }} className="font-display text-3xl font-extrabold">
          {view.scores[seat]}
        </motion.p>
      </div>
    );
  };

  const ready = s.readyForNext.includes(me.id);
  const w = s.outcome?.winner;
  const say = busy
    ? `${s.last?.by === s.mySeat ? 'You are' : `${partner?.name ?? 'Your partner'} is`} sowing…`
    : s.refilled
      ? `${s.refilled.seat === s.mySeat ? 'Your side was bare: you put' : `${partner?.name ?? 'Your partner'}'s side was bare: they put`} five stones back. ${myTurn ? 'Your turn!' : ''}`
      : myTurn
        ? picked === null
          ? 'Your turn: pick one of your squares'
          : 'Which way?'
        : `${partner?.name ?? 'Your partner'} is thinking…`;

  return (
    <main className={`mx-auto flex w-full flex-1 flex-col gap-3 ${over ? 'sm:max-w-[min(100%,max(34rem,calc((100dvh-29rem)*2.5)))]' : 'sm:max-w-[min(100%,calc((100dvh-17rem)*2.5))]'}`}>
      {panel((1 - s.mySeat) as 0 | 1)}
      <div className="rounded-2xl border-[3px] border-line bg-[#d9b382] p-1 shadow-[4px_4px_0_var(--line)]">
        <svg viewBox="0 0 760 300" className="block w-full select-none" role="group" aria-label="The board">
          {/* Chalk on the ground */}
          <g fill="none" stroke="#fffaf0" strokeWidth={5} strokeLinecap="round" opacity={0.92}>
            <path d="M130 46 C20 44 10 110 12 150 C10 192 22 256 130 254" />
            <path d="M630 46 C740 44 750 110 748 150 C750 192 738 256 630 254" />
            <path d="M130 46 H630 M130 150 H630 M130 254 H630" />
            {Array.from({ length: 6 }, (_, i) => (
              <path key={i} d={`M${LEFT + i * CW} 46V254`} />
            ))}
          </g>
          {Array.from({ length: RING }, (_, d) => {
            const i = toBoard(d);
            const q = view.board[i]!;
            const { x, y } = spot(d);
            const can = myTurn && sideOf(i) === s.mySeat && q.dan > 0;
            const hot = view.hand?.i === i || view.taken?.i === i;
            return (
              <g
                key={d}
                onClick={() => can && setPicked(picked === i ? null : i)}
                onKeyDown={(e) => can && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setPicked(i))}
                role={can ? 'button' : undefined}
                tabIndex={can ? 0 : undefined}
                aria-label={`${isQuan(i) ? 'Mandarin square' : sideOf(i) === s.mySeat ? `Your square ${d + 1}` : `Their square ${11 - d}`}: ${q.dan} stones${q.quan ? ' and the mandarin' : ''}`}
                className={can ? 'cursor-pointer' : ''}
              >
                {isQuan(i) ? (
                  <ellipse cx={x} cy={y} rx={56} ry={98} fill={hot ? '#fff3b0' : 'transparent'} opacity={0.6} />
                ) : (
                  <rect x={x - 46} y={y - 48} width={92} height={96} rx={10} fill={picked === i ? '#ffd166' : hot ? '#fff3b0' : can ? '#fff' : 'transparent'} opacity={picked === i ? 0.9 : hot ? 0.6 : 0.22} />
                )}
                <Stones i={i} q={q} d={d} />
                <text x={d < 5 || d > 5 && d < 11 ? x + 36 : x} y={d < 5 ? 246 : isQuan(i) ? 278 : 66} textAnchor="middle" fontSize={19} fontWeight={800} fill="#4a2f1b">
                  {q.dan || ''}
                </text>
                {view.hand?.i === i && (
                  <g>
                    <circle cx={x} cy={y - 56} r={20} fill="#2b2140" />
                    <text x={x} y={y - 49} textAnchor="middle" fontSize={20} fontWeight={800} fill="#fff">
                      {view.hand.n}
                    </text>
                  </g>
                )}
                {view.taken?.i === i && (
                  <motion.text initial={{ opacity: 0, y: y + 10 }} animate={{ opacity: 1, y: y - 12 }} x={x} textAnchor="middle" fontSize={46} fontWeight={800} fill="#fff" stroke="#2b2140" strokeWidth={8} paintOrder="stroke">
                    {view.taken.text}
                  </motion.text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {picked !== null && myTurn ? (
        <div className="grid grid-cols-2 gap-3">
          <button className="btn btn-pink" onClick={() => sow(-1)}>
            ⬅️ Sow left
          </button>
          <button className="btn btn-pink" onClick={() => sow(1)}>
            Sow right ➡️
          </button>
        </div>
      ) : (
        !over && <p className="flex min-h-[52px] items-center justify-center text-center font-display font-bold text-ink-soft">{say}</p>
      )}
      {panel(s.mySeat)}
      {over && (
        <section className="sticker flex flex-col gap-3 p-4">
          <p className="text-center font-display text-2xl font-extrabold">{w === null ? '🤝 A perfect split!' : w === s.mySeat ? '🏆 The harvest is yours!' : `🏆 ${partner?.name ?? 'Your partner'} wins the harvest!`}</p>
          <p className="text-center text-sm font-semibold text-ink-soft">
            Both ends are bare. Stones taken home: {s.outcome?.swept[s.mySeat]} for you, {s.outcome?.swept[s.mySeat ? 0 : 1]} for {partner?.name ?? 'them'}.
          </p>
          <button className="btn btn-mint w-full" disabled={ready} onClick={() => act('round:ready')}>
            {ready ? `Waiting for ${partner?.name ?? '…'}…` : '🪨 Play again'}
          </button>
          <div className="flex gap-3">
            <button
              className="btn btn-ghost flex-1"
              onClick={async () => {
                await leave();
                navigate('/o-an-quan');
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
    </main>
  );
}
