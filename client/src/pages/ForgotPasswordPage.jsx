import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { RaisedCard, InsetCard } from '../components/common/Card';
import { Input } from '../components/common/FormControls';
import { Button } from '../components/common/Button';

export default function ForgotPasswordPage() {
  const { addToast } = useToast();
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [devTokenHint, setDevTokenHint] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRequest = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      if (res.data?.data?.resetToken) {
        setDevTokenHint(res.data.data.resetToken);
        setToken(res.data.data.resetToken);
      }
      setStep('reset');
      addToast({
        title: 'Reset requested',
        message: 'Check your email or use the generated reset token.',
        type: 'info',
      });
    } catch (err) {
      addToast({
        title: 'Request failed',
        message: getApiErrorMessage(err),
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token: token.trim(), password });
      setStep('done');
      addToast({ title: 'Password updated', type: 'success' });
    } catch (err) {
      addToast({
        title: 'Reset failed',
        message: getApiErrorMessage(err),
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center text-white shadow-sm">
            <Layers className="w-5 h-5" />
          </div>
          <span className="text-xl font-bold text-text-primary tracking-tight">NexusBoard</span>
        </div>

        <RaisedCard>
          <h1 className="text-xl font-bold text-text-primary">Reset Password</h1>
          <p className="text-xs text-text-secondary mt-1 mb-5">
            Recover access to your NexusBoard account
          </p>

          {step === 'request' && (
            <form onSubmit={handleRequest} className="space-y-4">
              <Input
                label="Account Email"
                type="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button type="submit" loading={submitting} className="w-full">
                Send Reset Instructions
              </Button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={handleReset} className="space-y-4">
              {devTokenHint && (
                <InsetCard className="text-xs text-text-secondary break-all">
                  <span className="font-semibold text-accent">Dev Reset Token:</span>{' '}
                  {devTokenHint}
                </InsetCard>
              )}
              <Input
                label="Reset Token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
              <Input
                label="New Password"
                type="password"
                required
                placeholder="Min 8 chars, upper, lower & number"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button type="submit" loading={submitting} className="w-full">
                Update Password
              </Button>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center space-y-4">
              <p className="text-sm text-success font-medium">
                Your password has been reset successfully.
              </p>
              <Link to="/login" className="block">
                <Button className="w-full">Return to Sign In</Button>
              </Link>
            </div>
          )}

          <p className="text-xs text-text-secondary text-center mt-5">
            <Link to="/login" className="text-accent font-semibold hover:underline">
              Back to Sign In
            </Link>
          </p>
        </RaisedCard>
      </div>
    </div>
  );
}
