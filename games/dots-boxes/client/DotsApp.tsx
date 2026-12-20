import { kit } from './kit';
import { Lobby, Sheet } from './screens';

export default function DotsApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Dots <span className="text-pink">&amp;</span> Boxes
          </>
        ),
        emoji: '🔲',
        subtitle: 'Take turns drawing a line between two dots. Close a box and it’s yours, and you go again.',
        note: 'Straight from the back row of class.',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLAY: Sheet, OVER: Sheet }}
    />
  );
}
