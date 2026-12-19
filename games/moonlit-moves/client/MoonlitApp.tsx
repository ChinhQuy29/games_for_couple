import { kit } from './kit';
import { Lobby, Over, Play } from './screens';

export default function MoonlitApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Moonlit <span className="text-pink">Moves</span>
          </>
        ),
        emoji: '🌙',
        subtitle: 'A dance-off on the beat. Hit the steps, land the combos, and make up moves your partner has to echo.',
        note: 'Sound on! Four songs, keyboard or phone.',
      }}
      phases={{ LOBBY: Lobby, PLAY: Play, OVER: Over }}
    />
  );
}
