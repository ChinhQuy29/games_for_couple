import { kit } from './kit';
import { Lobby, River } from './screens';

export default function FlingApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Floating Market <span className="text-pink">Fling</span>
          </>
        ),
        emoji: '🥭',
        subtitle: 'Two boats on the river and a lot of ripe fruit. Take turns, read the wind, and let fly.',
        note: 'Keyboard, mouse or phone (best held sideways).',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLAY: River, OVER: River }}
    />
  );
}
