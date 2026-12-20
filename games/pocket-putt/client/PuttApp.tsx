import { kit } from './kit';
import { Green, Lobby } from './screens';

export default function PuttApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Pocket <span className="text-pink">Putt</span>
          </>
        ),
        emoji: '⛳',
        subtitle: 'Nine little golf courses with sand, ice, mushrooms and a mole. You both play at once; fewest strokes wins.',
        note: 'Pull back and let go. Mouse, keyboard or phone.',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLAY: Green, OVER: Green }}
    />
  );
}
