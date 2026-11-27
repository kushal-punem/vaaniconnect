import type { Engines } from '../types';
import { speechSupported } from '../voice/webSpeech';

// Shows which engines run right now. Keys only add upgrades; nothing needs a key.
export function StatusPanel({ engines }: { engines: Engines | null }) {
  const row = (label: string, on: boolean, onText: string, offText: string) => (
    <li><span>{label}</span><span className={`tag ${on ? 'on' : 'off'}`}>{on ? onText : offText}</span></li>
  );
  return (
    <div className="status">
      <h3>What is running right now</h3>
      <ul>
        {row('Speech to text: Chrome speech recognition (hi-IN)', speechSupported, 'Ready · no key', 'Use Chrome or type')}
        {row('Understanding: built-in Hinglish engine', true, 'Active · no key', '')}
        {row('Wispr Flow API (better speech)', !!engines?.wispr, 'Key set', 'Key not set')}
        {row('AI model (free-form speech, photo to form)', !!engines?.ai, 'Key set', 'Key not set')}
      </ul>
    </div>
  );
}
