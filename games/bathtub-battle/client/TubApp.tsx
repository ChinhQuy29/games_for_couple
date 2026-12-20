import { kit } from './kit';
import { Battle, Lobby, Place } from './screens';

export default function TubApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Bathtub <span className="text-pink">Battle</span>
          </>
        ),
        emoji: '🛁',
        subtitle: 'Hide your bath toys in the bubbles, then take turns splashing. Sink all of theirs first.',
        note: 'The pencil-and-paper classic, Sea Battle, in a warm bath.',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLACE: Place, PLAY: Battle, OVER: Battle }}
    />
  );
}
