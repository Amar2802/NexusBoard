import { Component } from 'react';
import { RaisedCard } from './Card';
import { Button } from './Button';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-bg flex items-center justify-center p-6">
          <RaisedCard className="max-w-md w-full text-center space-y-4">
            <h1 className="text-lg font-bold text-text-primary">Something went wrong</h1>
            <p className="text-xs text-text-secondary">{this.state.message}</p>
            <Button
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/dashboard';
              }}
            >
              Reload Dashboard
            </Button>
          </RaisedCard>
        </div>
      );
    }
    return this.props.children;
  }
}
