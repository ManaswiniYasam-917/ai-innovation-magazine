import React from 'react';
import { createRoot } from 'react-dom/client';
import { AdminApp } from './AdminApp';
import '../index.css';

class AdminErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl bg-white border border-rose-200 p-6 shadow-lg">
            <h2 className="text-lg font-bold text-rose-600">Admin Panel Error</h2>
            <pre className="mt-2 text-xs text-slate-700 whitespace-pre-wrap bg-slate-50 p-3 rounded border">
              {String(this.state.error?.stack || this.state.error?.message || this.state.error)}
            </pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <AdminErrorBoundary>
    <AdminApp />
  </AdminErrorBoundary>
);
