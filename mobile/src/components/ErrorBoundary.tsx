import React from "react";

interface State {
  error: Error | null;
}

/**
 * Last line of defence against the "white screen": without a boundary, ONE exception thrown while
 * rendering any component unmounts the whole React tree and leaves an empty page. With it, the user
 * gets a readable message and recovery actions, and the error is logged.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  private reload = () => window.location.reload();

  private reset = () => {
    try {
      if (window.confirm("Clear the local cache on this device? Unsynced changes will be lost. Data already synced to Google Sheets is not affected.")) {
        localStorage.clear();
        sessionStorage.clear();
      }
    } catch {
      /* storage unavailable – reload anyway */
    }
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        role="alert"
        className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-900 text-slate-100 p-6 text-center"
      >
        <div className="text-4xl" aria-hidden="true">
          ⚠️
        </div>
        <h1 className="text-xl font-bold">Something went wrong</h1>
        <p className="text-sm text-slate-400 max-w-xs">
          The app hit an unexpected error. Your data is stored on this device and in your Google Sheet.
        </p>
        <pre className="max-w-full max-h-36 overflow-auto text-left text-[11px] text-red-300 bg-slate-950/70 border border-slate-700 rounded-xl p-3 whitespace-pre-wrap break-words">
          {error.message}
        </pre>
        <div className="flex gap-3 flex-wrap justify-center">
          <button
            onClick={() => this.setState({ error: null })}
            className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-bold"
          >
            Try again
          </button>
          <button
            onClick={this.reload}
            className="px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-600 text-slate-200 text-sm font-bold"
          >
            Reload
          </button>
          <button
            onClick={this.reset}
            className="px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-600 text-slate-200 text-sm font-bold"
          >
            Reset local cache
          </button>
        </div>
      </div>
    );
  }
}
