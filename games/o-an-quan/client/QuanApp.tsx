import { kit } from './kit';
import { Lobby, Table } from './screens';

export default function QuanApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Ô Ăn <span className="text-pink">Quan</span>
          </>
        ),
        emoji: '🪨',
        subtitle: 'Pick up a square of stones, sow them one by one, and jump the gap to take what lies beyond.',
        note: 'The old pebble game, with its traditional rules.',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLAY: Table, OVER: Table }}
    />
  );
}
