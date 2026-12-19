import { kit } from './kit';
import { Lobby, Over, Play } from './screens';

export default function FlipApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Flip <span className="text-pink">&amp;</span> Match
          </>
        ),
        emoji: '🃏',
        subtitle: 'Flip two tiles, find the pairs. A match keeps your turn going; three misses and it passes to your partner.',
        note: 'Versus or together, 8 to 24 pairs. Works on phones too.',
      }}
      phases={{ LOBBY: Lobby, PLAY: Play, OVER: Over }}
    />
  );
}
