import { useCoach } from '../../store/coach';
import useVoices from '../../hooks/useVoices';
import { hasSpeech, pickDefaultVoice } from '../../lib/narration';

function voiceLabel(voice) {
  const lang = voice.lang ? ` (${voice.lang})` : '';
  return `${voice.name}${lang}`;
}

export function VoicePicker() {
  const voice = useCoach((s) => s.voice);
  const setVoice = useCoach((s) => s.setVoice);
  const voices = useVoices();

  if (!hasSpeech()) return null;

  const auto = pickDefaultVoice(voices);
  const known = voice && voices.some((v) => v.voiceURI === voice);

  return (
    <label className="speech-option speech-voice">
      <span className="text-muted">Voice</span>
      <select
        aria-label="Narration voice"
        value={known ? voice : ''}
        onChange={(event) => setVoice(event.target.value || null)}
      >
        <option value="">{auto ? `Auto · ${auto.name}` : 'Auto'}</option>
        {voices.map((v) => (
          <option key={v.voiceURI} value={v.voiceURI}>
            {voiceLabel(v)}
          </option>
        ))}
      </select>
    </label>
  );
}
