import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_KEY } from '../../lib/narration';
import { DRILLS } from '../../data/drills';
import App from '../../App';
import { useCoach } from '../../store/coach';
import { VoicePicker } from './VoicePicker';

const VOICES = [
  { name: 'Alex', lang: 'en-US', voiceURI: 'alex', default: true },
  { name: 'Zoe', lang: 'en-AU', voiceURI: 'zoe', default: false },
];

describe('VoicePicker', () => {
  let synth;

  beforeEach(() => {
    synth = {
      cancel: vi.fn(),
      speak: vi.fn(),
      getVoices: vi.fn(() => VOICES),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    window.speechSynthesis = synth;
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
  });

  afterEach(() => {
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
  });

  it('renders nothing when the browser cannot speak', () => {
    delete window.speechSynthesis;
    const { container } = render(<VoicePicker />);
    expect(container).toBeEmptyDOMElement();
  });

  it('speaks once per voice change in the full app and persists the choice', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Begin practice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Narrate' }));
    expect(synth.speak).toHaveBeenCalledTimes(1);
    synth.speak.mockClear();
    const select = screen.getByRole('combobox', { name: 'Narration voice' });
    expect(select).toHaveValue('');
    expect(screen.getByRole('option', { name: /Auto · Alex/ })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'zoe' } });

    expect(useCoach.getState().voice).toBe('zoe');
    expect(localStorage.getItem(VOICE_KEY)).toBe('zoe');
    expect(select).toHaveValue('zoe');
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.speak.mock.calls[0][0].voice.voiceURI).toBe('zoe');
    expect(synth.speak.mock.calls[0][0].text).toBe(DRILLS.superman.narration);
    fireEvent.change(select, { target: { value: '' } });
    expect(synth.speak).toHaveBeenCalledTimes(2);
    expect(synth.speak.mock.calls[1][0].voice.voiceURI).toBe('alex');
    expect(localStorage.getItem(VOICE_KEY)).toBeNull();
  });

  it('restores the stored voice on hydrate', () => {
    localStorage.setItem(VOICE_KEY, 'zoe');
    useCoach.getState().hydrate();
    render(<VoicePicker />);
    expect(screen.getByRole('combobox', { name: 'Narration voice' })).toHaveValue('zoe');
  });
});
