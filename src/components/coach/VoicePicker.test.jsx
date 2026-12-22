import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_KEY } from '../../lib/narration';
import { explanations } from '../../data/lessons';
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

  it('keeps all five sections available as text without speech support', () => {
    delete window.speechSynthesis;
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Begin practice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Narrate' }));
    const panel = within(screen.getByRole('region', { name: 'Narration' }));
    expect(panel.getByText(/no speech player/)).toBeVisible();
    expect(panel.queryByRole('button', { name: 'Replay narration' })).toBeNull();
    for (const line of explanations.superman) {
      fireEvent.click(panel.getByRole('button', { name: 'Next section' }));
      expect(panel.getByText(line)).toBeVisible();
    }
    expect(panel.getByRole('button', { name: 'Next section' })).toBeDisabled();
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('uses late-loading voices on replay and shows the transcript through a failure', () => {
    synth.getVoices.mockReturnValue([]);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Begin practice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Narrate' }));
    const first = synth.speak.mock.calls[0][0];
    expect(first.lang).toBe('en');
    act(() => first.onerror());
    expect(screen.getByRole('alert')).toHaveTextContent(/Audio/);
    synth.getVoices.mockReturnValue(VOICES);
    act(() => synth.addEventListener.mock.calls.at(-1)[1]());
    expect(screen.getByRole('option', { name: /Auto · Alex/ })).toBeInTheDocument();
    expect(synth.speak).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Replay narration' }));
    expect(synth.speak.mock.calls[1][0].voice).toBe(VOICES[0]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('continues the explanation after a focused cue and keeps speech pace separate', () => {
    render(<App />);
    const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
    click('Begin practice');
    click('Narrate');
    click('Next section');
    const text = () => synth.speak.mock.calls.at(-1)[0].text;
    expect(text()).toBe(explanations.superman[0]);
    click('Heavy head');
    expect(text()).toBe(DRILLS.superman.tags[0].tip);
    click('Continue lesson');
    expect(text()).toBe(explanations.superman[0]);
    fireEvent.change(screen.getByRole('combobox', { name: 'Narration pace' }), {
      target: { value: '1.06' },
    });
    expect(synth.speak.mock.calls.at(-1)[0].rate).toBe(1.06);
    expect(text()).toBe(explanations.superman[0]);
    expect(useCoach.getState().speed).toBe(1);
    click('Quick cue');
    expect(text()).toBe(DRILLS.superman.tags[0].tip);
    expect(screen.queryByRole('button', { name: 'Next section' })).toBeNull();
  });
});
