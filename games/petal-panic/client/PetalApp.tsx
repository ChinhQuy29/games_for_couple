import { kit } from './kit';
import { Lobby, Over, Play } from './screens';

export default function PetalApp() {
  return (
    <kit.AppShell
      wide
      home={{
        title: (
          <>
            Petal <span className="text-pink">Panic</span>
          </>
        ),
        emoji: '🌸',
        subtitle: 'Plant seed-bombs, dodge the bursts and paint the garden your color. Knock your partner out, or own more ground when time runs out.',
        note: 'Four critters, five gardens. Keyboard or phone.',
      }}
      phases={{ LOBBY: Lobby, PLAY: Play, OVER: Over }}
    />
  );
}
