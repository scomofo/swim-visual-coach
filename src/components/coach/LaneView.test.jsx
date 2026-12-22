import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LaneView } from './LaneView';

vi.mock('../pool/PoolCanvas', () => ({
  PoolCanvas: ({ canvasRef }) => <canvas aria-label="Swimmer" ref={canvasRef} />,
}));

afterEach(() => vi.restoreAllMocks());

describe('3D lane recovery', () => {
  it('can retry a failed WebGL configuration without leaving the lesson', async () => {
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValueOnce(null)
      .mockReturnValue({ isContextLost: () => false });
    render(<LaneView />);
    expect(await screen.findByRole('alert')).toHaveTextContent('WebGL 2');
    expect(getContext).toHaveBeenCalledWith(
      'webgl2',
      expect.objectContaining({
        antialias: true,
        powerPreference: 'high-performance',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry 3D view' }));
    expect(screen.getByLabelText('Swimmer')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps a blocked graphics request inside the lane', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new DOMException('WebGL blocked', 'SecurityError');
    });
    render(<LaneView />);
    expect(await screen.findByRole('alert')).toHaveTextContent('WebGL 2');
    expect(screen.queryByLabelText('Swimmer')).toBeNull();
  });

  it('offers a new canvas after losing the active context', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      isContextLost: () => false,
    });
    render(<LaneView />);
    const canvas = await screen.findByLabelText('Swimmer');
    fireEvent(canvas, new Event('webglcontextlost'));
    expect(await screen.findByRole('alert')).toHaveTextContent('lesson notes');
    fireEvent.click(screen.getByRole('button', { name: 'Retry 3D view' }));
    expect(screen.getByLabelText('Swimmer')).not.toBe(canvas);
  });
});
