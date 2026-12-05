import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/andika/400.css';
import '@fontsource/andika/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './index.css';
import App from './App';

declare global {
  interface Window {
    /** Set by the startup safety net in index.html: shows the error with a reload button. */
    __pandaBootFail?: (err: unknown) => void;
  }
}

/** Without this, one render error unmounts the whole app and leaves a blank screen. */
class RootBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('App crashed', error);
    window.__pandaBootFail?.(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <RootBoundary>
        <App />
      </RootBoundary>
    </StrictMode>,
  );
}
