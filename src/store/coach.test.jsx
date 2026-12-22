import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  LEGACY_PROGRESS_KEY,
  ONBOARD_KEY,
  PROGRESS_KEY,
  SESSION_KEY,
  useCoach,
} from './coach';

afterEach(() => vi.restoreAllMocks());

describe('saved mastery', () => {
  it('keeps drills finished in two tabs with different in-memory progress', () => {
    useCoach.getState().hydrate();
    useCoach.getState().markComplete('superman');
    useCoach.setState({ completed: {} });
    useCoach.getState().markComplete('flutter');
    useCoach.setState({ completed: {}, hydrated: false });
    useCoach.getState().hydrate();
    expect(useCoach.getState().completed).toEqual({ superman: true, flutter: true });
  });

  it('resumes the last selected drill without awarding mastery', () => {
    useCoach.getState().setDrill('rhythm');
    expect(localStorage.getItem(SESSION_KEY)).toBe('rhythm');
    useCoach.setState({ drill: 'superman', hydrated: false });
    useCoach.getState().hydrate();
    expect(useCoach.getState().drill).toBe('rhythm');
    expect(useCoach.getState().completed).toEqual({});
  });

  it.each(['unknown', 'constructor', '__proto__'])(
    'ignores invalid saved and selected drill %s',
    (id) => {
      localStorage.setItem(SESSION_KEY, id);
      useCoach.getState().hydrate();
      useCoach.getState().setDrill(id);
      useCoach.getState().markComplete(id);
      expect(useCoach.getState().drill).toBe('superman');
      expect(useCoach.getState().completed).toEqual({});
    },
  );

  it('merges previously saved v2 mastery with new v3 completions', () => {
    localStorage.setItem(ONBOARD_KEY, '1');
    localStorage.setItem(
      LEGACY_PROGRESS_KEY,
      JSON.stringify({ superman: true, flutter: true }),
    );
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ comparison: true }));
    render(<App />);

    expect(screen.getByText('3 / 14 mastered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mastered' })).toBeDisabled();
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY))).toEqual({
      superman: true,
      flutter: true,
      comparison: true,
    });
    expect(localStorage.getItem(LEGACY_PROGRESS_KEY)).not.toBeNull();
  });

  it.each(['null', '[]', '"bad"', '{broken'])(
    'recovers legacy mastery when current storage contains %s',
    (raw) => {
      localStorage.setItem(
        LEGACY_PROGRESS_KEY,
        JSON.stringify({ superman: true, flutter: 'true', missing: true }),
      );
      localStorage.setItem(PROGRESS_KEY, raw);
      useCoach.getState().hydrate();
      expect(useCoach.getState().completed).toEqual({ superman: true });
    },
  );

  it('does not migrate v1 progress that counted opening a drill as mastery', () => {
    localStorage.setItem(
      'swim-visual-coach-progress-v1',
      JSON.stringify({ superman: true }),
    );
    useCoach.getState().hydrate();
    expect(useCoach.getState().completed).toEqual({});
  });

  it('allows onboarding and mastery when all storage access is denied', () => {
    const getItem = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new DOMException('Storage denied', 'SecurityError');
      });
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('Storage denied', 'SecurityError');
      });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Begin practice' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark mastered' }));
    expect(screen.getByText('1 / 14 mastered')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('couldn’t save one drill');
    expect(screen.queryByText('Drill mastered')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next drill' }));
    expect(
      screen.getByRole('heading', { name: 'Lazy Flutter' }),
    ).toBeInTheDocument();
    getItem.mockRestore();
    setItem.mockRestore();
  });

  it('keeps pending mastery visible and retries only failed saves', () => {
    localStorage.setItem(ONBOARD_KEY, '1');
    render(<App />);
    const write = Storage.prototype.setItem;
    const blocked = new Set(['superman', 'flutter']);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
      if (blocked.has(key.split(':')[1])) {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return write.call(this, key, value);
    });
    const master = () => fireEvent.click(screen.getByRole('button', { name: 'Mark mastered' }));
    const retry = () => fireEvent.click(screen.getByRole('button', { name: 'Try saving again' }));
    master();
    fireEvent.click(screen.getByRole('button', { name: 'Next drill' }));
    master();
    expect(screen.getByRole('alert')).toHaveTextContent('couldn’t save 2 drills');
    expect(screen.getByText('2 / 14 mastered')).toBeInTheDocument();
    blocked.delete('superman');
    retry();
    expect(screen.getByRole('alert')).toHaveTextContent('couldn’t save one drill');
    expect(localStorage.getItem(`${PROGRESS_KEY}:superman`)).toBe('1');
    expect(localStorage.getItem(`${PROGRESS_KEY}:flutter`)).toBeNull();
    blocked.clear();
    retry();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(localStorage.getItem(`${PROGRESS_KEY}:flutter`)).toBe('1');
    expect(screen.getByText('2 / 14 mastered')).toBeInTheDocument();
  });

  it('keeps migrated mastery usable when saving fails', () => {
    localStorage.setItem(
      LEGACY_PROGRESS_KEY,
      JSON.stringify({ superman: true }),
    );
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('Storage full', 'QuotaExceededError');
      });
    useCoach.getState().hydrate();
    expect(useCoach.getState().completed).toEqual({ superman: true });
    setItem.mockRestore();
  });
});
