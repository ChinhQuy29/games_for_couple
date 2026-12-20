import { kit } from './kit';
import { Lobby, Table } from './screens';

export default function NoodleApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Noodle <span className="text-pink">Duel</span>
          </>
        ),
        emoji: '🍜',
        subtitle: 'Slither around the table, eat the toppings, and bite pieces off each other. The longer noodle wins.',
        note: 'Nobody is ever out. Keyboard or phone.',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLAY: Table, OVER: Table }}
    />
  );
}
