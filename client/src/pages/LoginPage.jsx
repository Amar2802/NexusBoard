import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Layers, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import { RaisedCard } from '../components/common/Card';
import { Input } from '../components/common/FormControls';
import { Button, IconButton } from '../components/common/Button';

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!email.trim()) next.email = 'Email is required';
    if (!password) next.password = 'Password is required';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      addToast({ title: 'Welcome back', type: 'success' });
      navigate(from, { replace: true });
    } catch (err) {
      addToast({
        title: 'Sign in failed',
        message: getApiErrorMessage(err, 'Invalid credentials'),
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg flex flex-col justify-center items-center p-4 relative">
      <div className="absolute top-4 right-4">
        <IconButton label="Toggle theme" onClick={toggleTheme}>
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-warning" />
          ) : (
            <Moon className="w-4 h-4 text-accent" />
          )}
        </IconButton>
      </div>

      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center text-white shadow-sm">
            <Layers className="w-5 h-5" />
          </div>
          <span className="text-xl font-bold text-text-primary tracking-tight">NexusBoard</span>
        </div>

        <RaisedCard>
          <h1 className="text-xl font-bold text-text-primary">Sign in to your account</h1>
          <p className="text-xs text-text-secondary mt-1 mb-6">
            Collaborate on workspaces and real-time Kanban boards
          </p>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Email Address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />

            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />

            <div className="flex justify-end">
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-accent hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              Sign In
            </Button>
          </form>

          <p className="text-xs text-text-secondary text-center mt-5">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="text-accent font-semibold hover:underline">
              Create one
            </Link>
          </p>
        </RaisedCard>
      </div>
    </div>
  );
}
