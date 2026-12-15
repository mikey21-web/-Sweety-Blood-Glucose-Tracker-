import { Component } from 'react';

// Every page is a lazy route, so a chunk that fails to load leaves React with
// nothing to render. Without this, that is a blank screen.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('Route failed to load', error);
  }

  handleReload = () => {
    try {
      sessionStorage.removeItem('sweety-preload-reloaded');
    } catch {
      // Session storage can be unavailable; a reload still works.
    }
    window.location.reload();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page-loading">
        <h1>Sweety has been updated</h1>
        <p className="muted">
          This page could not load, which usually means the app was updated while it was open.
        </p>
        <button type="button" className="btn primary" onClick={this.handleReload}>
          Reload
        </button>
      </div>
    );
  }
}
