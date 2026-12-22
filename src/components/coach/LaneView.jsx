import { Component, lazy, Suspense } from 'react';

// Browsers can cache a failed module fetch for this document. A reload also
// picks up the current chunk name if the site was updated between requests.
const PoolCanvas = lazy(() =>
  import('../pool/PoolCanvas').then(
    (module) => ({ default: module.PoolCanvas }),
    () => ({ default: DownloadFailure }),
  ),
);

function DownloadFailure() {
  return <LaneFailure download onRetry={() => window.location.reload()} />;
}

function LaneFailure({ download, onRetry }) {
  return (
    <div className="lane-failure relative z-10 grid h-full place-content-center gap-3 bg-surface px-5 text-center">
      <div role="alert" className="max-w-sm">
        <p className="font-medium text-fg">
          {download ? 'The 3D lesson could not load.' : 'The 3D view is unavailable.'}
        </p>
        <p className="mt-2 text-sm text-muted">
          {download
            ? 'Check your connection and reload the page.'
            : 'Try again or use a browser with WebGL 2 enabled.'}{' '}
          You can still read the lesson notes and switch drills.
        </p>
      </div>
      <button
        type="button"
        className="min-h-11 justify-self-center rounded-md bg-accent px-5 text-sm font-medium text-accent-fg"
        onClick={onRetry}
      >
        {download ? 'Reload page' : 'Retry 3D view'}
      </button>
    </div>
  );
}

export class LaneView extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  onCanvas = (canvas) => {
    if (!canvas) return;
    // Fiber configures Three asynchronously after the first resize. Check the
    // same canvas here so a rejected context never reaches that async path.
    // Three requests alpha on the context and controls opacity at render time.
    const onLoss = () => this.setState({ failed: true });
    let gl;
    try {
      gl = canvas.getContext('webgl2', {
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      // A restricted browser can throw instead of returning a null context.
      onLoss();
      return;
    }
    if (!gl || gl.isContextLost()) {
      onLoss();
      return;
    }
    canvas.addEventListener('webglcontextlost', onLoss);
    return () => canvas.removeEventListener('webglcontextlost', onLoss);
  };

  render() {
    if (this.state.failed) {
      return <LaneFailure onRetry={() => this.setState({ failed: false })} />;
    }
    return (
      <Suspense
        fallback={
          <p role="status" className="grid h-full place-items-center text-sm text-muted">
            Filling the lane…
          </p>
        }
      >
        <PoolCanvas canvasRef={this.onCanvas} />
      </Suspense>
    );
  }
}
