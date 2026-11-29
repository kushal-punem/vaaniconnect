import type { Engines } from '../types';
import { speechSupported } from '../voice/webSpeech';
import { voiceName } from '../voice/tts';

// Shows which engines run right now. Keys only add upgrades; nothing needs a key.
export function StatusPanel({ engines }: { engines: Engines | null }) {
  const row = (label: string, on: boolean, onText: string, offText: string) => (
    <li><span>{label}</span><span className={`tag ${on ? 'on' : 'off'}`}>{on ? onText : offText}</span></li>
  );
  return (
    <details className="fold status">
      <summary>What is running <span className="tag on">No key needed</span></summary>
      <ul>
        {row('Speech to text · Chrome (hi-IN)', speechSupported, 'Ready', 'Use Chrome or type')}
        {row(`Voice · ${voiceName() || 'browser default'}`, Boolean(voiceName()), 'Ready', 'No Hindi voice')}
        {row('Understanding · built-in Hinglish engine', true, 'Active', '')}
        {row('Wispr Flow API · better speech', !!engines?.wispr, 'Key set', 'Key not set')}
        {row('AI model · free-form speech', !!engines?.ai, 'Key set', 'Key not set')}
      </ul>
    </details>
  );
}
