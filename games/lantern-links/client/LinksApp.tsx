import { kit } from './kit';
import { Lobby, Board } from './screens';

export default function LinksApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Lantern <span className="text-pink">Links</span>
          </>
        ),
        emoji: '🏮',
        subtitle: 'Find two matching tiles and link them with two turns or fewer, before your partner does.',
        note: 'One board, two pairs of eyes. Works on phones too.',
      }}
      // The same screen plays and ends a game, so the last move can finish before the result shows.
      phases={{ LOBBY: Lobby, PLAY: Board, OVER: Board }}
    />
  );
}
