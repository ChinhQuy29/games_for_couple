import { kit } from './kit';
import { Lobby, Sheet } from './screens';

export default function CaroApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Cờ <span className="text-pink">Caro</span>
          </>
        ),
        emoji: '✏️',
        subtitle: 'X and O on squared paper: five in a row wins, unless both ends are blocked.',
        note: 'The classic from the back of every school notebook.',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLAY: Sheet, OVER: Sheet }}
    />
  );
}
