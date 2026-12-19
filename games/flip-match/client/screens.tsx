import { useRef, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PLAYER_COLORS } from '@gfc/kit/client';
import { COLUMNS, DECK_LABEL, DECK_OPTIONS, MODE_OPTIONS, PAIR_OPTIONS, TIMING, TRIES_OPTIONS, type PublicState, type PublicTile } from '../shared';
import { kit } from './kit';

const { useGame, useRoom, LobbyShell, Choice, FirstChoice, Avatar } = kit;

const hearts = (n: number, of: number) => '❤️'.repeat(n) + '🤍'.repeat(Math.max(0, of - n));

export function Lobby() {
  const { act } = useGame();
  const { s } = useRoom();
  const set = (patch: object) => act('settings:update', patch);
  const t = s.settings.tries;
  return (
    <LobbyShell
      startLabel="Deal the tiles 🃏"
      howTo={
        <>
          <h2 className="font-display text-xl font-extrabold">How it works</h2>
          <p>🃏 Pairs of tiles lie face down. On your turn, flip <b>two</b>.</p>
          <p>✅ Same picture? The pair is yours, it costs <b>no try</b>, and you keep flipping.</p>
          <p>❌ Different? You lose a try ({hearts(t, t)}). Both stay up for a moment, so you <b>both</b> get to memorize them. Out of tries: your partner's turn.</p>
          <p>{s.settings.mode === 'versus' ? '🏆 Most pairs when the board is empty wins.' : '🤝 Clear the board together with as few misses as you can.'}</p>
        </>
      }
      settings={
        <>
          <Choice label="Mode" value={s.settings.mode} options={MODE_OPTIONS} onPick={(mode) => set({ mode })} render={(m) => (m === 'versus' ? '⚔️ Versus' : '🤝 Together')} />
          <FirstChoice label="🎯 Who flips first?" />
          <Choice label="Pairs" value={s.settings.pairs} options={PAIR_OPTIONS} onPick={(pairs) => set({ pairs })} render={(p) => `${p} (${COLUMNS[p]}×${(p * 2) / COLUMNS[p]})`} />
          <Choice label="Tries per turn" value={s.settings.tries} options={TRIES_OPTIONS} onPick={(tries) => set({ tries })} render={(n) => hearts(n, n)} />
          <Choice label="Deck" value={s.settings.deck} options={DECK_OPTIONS} onPick={(deck) => set({ deck })} render={(d) => DECK_LABEL[d]} />
        </>
      }
    />
  );
}

/** Who may flip next: during the last miss's reveal, that's already the partner. */
const nextTurn = (s: PublicState) => (s.reveal && s.triesLeft === 0 ? ((1 - s.turn) as 0 | 1) : s.turn);

function Tile({ t, i, s, onFlip, small }: { t: PublicTile; i: number; s: PublicState; onFlip?: (i: number) => void; small?: boolean }) {
  const reduce = useReducedMotion();
  // Keep the last face so it stays visible while the tile turns back over.
  const lastFace = useRef(t.face);
  if (t.face) lastFace.current = t.face;
  const shown = t.face !== null;
  const gone = t.by !== null;
  const ev = s.event;
  const missed = ev?.kind === 'miss' && t.up && ev.tiles.includes(i);
  const justMatched = ev?.kind === 'match' && ev.tiles.includes(i);
  const clickable = !!onFlip && !shown && !gone;
  return (
    <button
      onClick={() => clickable && onFlip?.(i)}
      disabled={!clickable}
      aria-label={gone ? `${t.face}, matched` : shown ? `${t.face}, face up` : `Tile ${i + 1}, face down`}
      className={`group relative aspect-square [container-type:size] [perspective:700px] ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <motion.div
        className="absolute inset-0 [transform-style:preserve-3d]"
        initial={false}
        animate={{
          rotateY: shown ? 180 : 0,
          scale: gone ? (justMatched && !reduce ? [1, 1.15, 0.92] : 0.92) : 1,
          x: missed && !reduce ? [0, -6, 6, -4, 4, 0] : 0,
        }}
        transition={{ duration: reduce ? 0 : 0.35, x: { delay: 0.35, duration: 0.35 } }}
      >
        {/* Back */}
        <div
          className={`absolute inset-0 rounded-xl border-[3px] border-line shadow-[0_4px_0_var(--line)] [backface-visibility:hidden] ${clickable ? 'group-hover:-translate-y-0.5 group-active:translate-y-0.5' : ''} transition-transform`}
          style={{
            background:
              'radial-gradient(circle at 25% 25%, rgba(255,255,255,.35) 0 9%, transparent 10%), radial-gradient(circle at 75% 75%, rgba(255,255,255,.35) 0 9%, transparent 10%), linear-gradient(135deg, #ff4f8b, #9b5de5)',
            backgroundSize: '50% 50%, 50% 50%, 100% 100%',
          }}
        >
          <span className="absolute inset-0 flex items-center justify-center font-display text-[38cqh] font-extrabold text-white/90 drop-shadow-[2px_2px_0_var(--line)]">
            {small ? '' : '?'}
          </span>
        </div>
        {/* Face */}
        <div
          className={`absolute inset-0 flex items-center justify-center rounded-xl border-[3px] bg-[#fff8e7] shadow-[0_4px_0_var(--line)] [backface-visibility:hidden] [transform:rotateY(180deg)] ${
            missed ? 'border-[#ff4f4f] bg-[#ffe1e1]' : 'border-line'
          }`}
          style={gone ? { borderColor: PLAYER_COLORS[t.by!], background: `color-mix(in srgb, ${PLAYER_COLORS[t.by!]} 30%, #fff8e7)` } : undefined}
        >
          <span className={`select-none text-[58cqh] leading-none ${gone ? 'opacity-75' : ''}`}>{lastFace.current}</span>
        </div>
      </motion.div>
    </button>
  );
}

function Board({ s, onFlip, small }: { s: PublicState; onFlip?: (i: number) => void; small?: boolean }) {
  const cols = COLUMNS[s.settings.pairs];
  const rows = (s.settings.pairs * 2) / cols;
  // Narrow phones get at most 6 columns (more rows; the page scrolls).
  const phoneCols = Math.min(cols, s.settings.pairs >= 18 ? 6 : 4);
  return (
    <div
      className={`mx-auto grid w-full gap-1.5 sm:gap-2.5 [grid-template-columns:repeat(var(--pc),minmax(0,1fr))] sm:[grid-template-columns:repeat(var(--c),minmax(0,1fr))] ${small ? 'max-w-md' : 'sm:max-w-[min(100%,var(--fit))]'}`}
      style={{ '--c': cols, '--pc': phoneCols, '--fit': `calc((100dvh - 250px) * ${cols} / ${rows})` } as CSSProperties}
    >
      {s.tiles.map((t, i) => (
        <Tile key={i} t={t} i={i} s={s} onFlip={onFlip} small={small} />
      ))}
    </div>
  );
}

function PlayerPanel({ seat }: { seat: 0 | 1 }) {
  const { s } = useRoom();
  const p = s.players[seat];
  const active = nextTurn(s) === seat;
  const tries = s.reveal && s.triesLeft === 0 && active ? s.settings.tries : s.turn === seat ? s.triesLeft : s.settings.tries;
  if (!p) return <div />;
  return (
    <motion.div
      animate={{ scale: active ? 1 : 0.96, opacity: active ? 1 : 0.7 }}
      className={`sticker flex items-center gap-2 px-3 py-2 ${seat ? 'flex-row-reverse text-right' : ''}`}
      style={active ? { boxShadow: `0 0 0 4px ${PLAYER_COLORS[seat]}, 0 4px 0 var(--line)` } : undefined}
    >
      <Avatar id={p.id} size="text-3xl" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-extrabold" style={{ color: PLAYER_COLORS[seat] }}>
          {p.id === s.you ? `${p.name} (you)` : p.name}
        </p>
        <p className="text-sm leading-tight">{active ? hearts(tries, s.settings.tries) : <span className="text-ink-soft">waiting…</span>}</p>
      </div>
      <p className="font-display text-3xl font-extrabold">{s.stats[seat].pairs}</p>
    </motion.div>
  );
}

function Banner() {
  const { s } = useRoom();
  const reduce = useReducedMotion();
  const name = (seat: 0 | 1) => (seat === s.mySeat ? 'You' : (s.players[seat]?.name ?? 'Your partner'));
  const ev = s.event;
  let text: string;
  let tone = '';
  if (!ev) text = nextTurn(s) === s.mySeat ? 'You go first: flip a tile! 🎯' : `${name(nextTurn(s))} goes first 👀`;
  else if (ev.kind === 'match') {
    const mine = ev.by === s.mySeat;
    text = `${ev.lucky ? '🍀 Lucky! ' : ''}${mine ? 'Match! Keep going' : `${name(ev.by)} found a pair`}${ev.streak > 1 ? ` 🔥×${ev.streak}` : mine ? ' 🔥' : ''}`;
    tone = '!bg-mint text-[#2b2140]';
  } else if (ev.kind === 'miss') {
    const mine = ev.by === s.mySeat;
    const left = ev.triesLeft ? `${ev.triesLeft} ${ev.triesLeft === 1 ? 'try' : 'tries'} left` : 'out of tries';
    text = ev.slip ? `🙈 ${mine ? "You'd" : `${name(ev.by)} had`} seen that one! ${left}` : `${mine ? 'Miss!' : `${name(ev.by)} missed:`} ${left}. Remember them 👀`;
    tone = '!bg-[#ffe1e1] text-[#2b2140]';
  } else {
    text = ev.to === s.mySeat ? `Your turn! ${hearts(s.settings.tries, s.settings.tries)}` : `${name(ev.to)}'s turn 👀`;
    tone = ev.to === s.mySeat ? '!bg-yellow text-on-accent' : '';
  }
  return (
    <div className="flex justify-center">
      <AnimatePresence mode="wait">
        <motion.p
          key={s.eventId}
          initial={reduce ? false : { y: -10, opacity: 0, scale: 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={reduce ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`sticker px-4 py-1.5 text-center font-display font-extrabold ${tone}`}
        >
          {text}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

export function Play() {
  const { act, clockOffset } = useGame();
  const { s } = useRoom();
  const myTurn = nextTurn(s) === s.mySeat;
  const busy = useRef(false);
  const pairsLeft = s.tiles.filter((t) => t.by === null).length / 2;
  const misses = s.stats[0].misses + s.stats[1].misses;

  async function flip(i: number) {
    if (!myTurn || busy.current) return;
    // A miss is shown for a moment before anyone can flip on (the server checks too).
    if (s.reveal && Date.now() + clockOffset < s.reveal.shownAt + TIMING.minShowMs) return;
    busy.current = true;
    await act('flip', { tile: i });
    busy.current = false;
  }

  return (
    <main className="flex flex-1 flex-col gap-3">
      <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
        <PlayerPanel seat={0} />
        <div className="order-last col-span-2 text-center font-display font-extrabold text-ink-soft sm:order-none sm:col-span-1">
          {pairsLeft} pair{pairsLeft === 1 ? '' : 's'} left
          {s.settings.mode === 'together' && <span> · {misses} miss{misses === 1 ? '' : 'es'}</span>}
        </div>
        <PlayerPanel seat={1} />
      </div>
      <Banner />
      <Board s={s} onFlip={myTurn ? flip : undefined} />
    </main>
  );
}

function verdict(misses: number, pairs: number) {
  const r = misses / pairs;
  if (r <= 0.5) return '🐘 Elephant memory!';
  if (r <= 1) return '⭐⭐⭐ Dream team';
  if (r <= 1.6) return '⭐⭐ Nicely done';
  return '🐟 Goldfish mode, but you got there';
}

export function Over() {
  const { act, leave } = useGame();
  const { s, me, partner } = useRoom();
  const reduce = useReducedMotion();
  const navigate = useNavigate();
  const o = s.outcome;
  if (!o) return null;
  const together = s.settings.mode === 'together';
  const winner = o.winner === null ? null : s.players[o.winner];
  const title = together ? `🤝 Board cleared with ${o.misses} miss${o.misses === 1 ? '' : 'es'}!` : winner ? (winner.id === s.you ? '🏆 You win!' : `🏆 ${winner.name} wins!`) : "🤝 It's a tie!";
  const iAmReady = s.readyForNext.includes(me.id);
  const [a, b] = s.players;
  const best = s.record.best[s.settings.pairs];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5">
      <motion.h1
        initial={reduce ? false : { scale: 1.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="sticker self-center !bg-yellow px-6 py-3 text-center font-display text-3xl font-extrabold text-on-accent sm:text-4xl"
      >
        {title}
      </motion.h1>
      <p className="text-center font-display text-lg font-extrabold">
        {together
          ? `${verdict(o.misses, s.settings.pairs)}${o.newBest ? ' · 🎉 New best!' : best !== undefined ? ` · Best on ${s.settings.pairs} pairs: ${best}` : ''}`
          : a && b && `Record: ${a.name} ${s.record.wins[a.id] ?? 0} – ${s.record.wins[b.id] ?? 0} ${b.name}${s.record.ties ? ` (${s.record.ties} tie${s.record.ties === 1 ? '' : 's'})` : ''}`}
      </p>
      <section className="grid grid-cols-2 gap-3">
        {s.players.map((p, seat) => {
          const st = s.stats[seat]!;
          return (
            <div key={p.id} className={`sticker flex flex-col items-center gap-0.5 p-4 text-center ${o.winner === seat ? '!bg-yellow text-on-accent' : ''}`}>
              <Avatar id={p.id} size="text-4xl" />
              <p className="font-display text-xl font-extrabold" style={{ color: o.winner === seat ? undefined : PLAYER_COLORS[seat] }}>
                {p.name}
              </p>
              <p className="font-display text-4xl font-extrabold">{st.pairs}</p>
              <p className="text-sm font-semibold">pairs</p>
              <p className="font-semibold">🔥 best streak: {st.bestStreak}</p>
              <p className="font-semibold">🍀 lucky: {st.lucky}</p>
              <p className="font-semibold">❌ misses: {st.misses}</p>
              <p className="font-semibold">🙈 slips: {st.slips}</p>
            </div>
          );
        })}
      </section>
      <Board s={s} small />
      <button className="btn btn-mint w-full" disabled={iAmReady} onClick={() => act('round:ready')}>
        {iAmReady ? `Waiting for ${partner?.name ?? '…'}…` : '🃏 Play again (new board)'}
      </button>
      <div className="flex gap-3">
        <button
          className="btn btn-ghost flex-1"
          onClick={async () => {
            await leave();
            navigate('/flip');
          }}
        >
          🏠 Leave
        </button>
        {me.isHost && (
          <button className="btn btn-sky flex-1" onClick={() => act('game:rematch')}>
            ⚙️ Change settings
          </button>
        )}
      </div>
    </main>
  );
}
