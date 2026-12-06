import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layers, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import { RaisedCard } from '../components/common/Card';
import { Input } from '../components/common/FormControls';
import { Button, IconButton } from '../components/common/Button';

export default function RegisterPage() {
  const { register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (name.trim().length < 2) next.name = 'Name must be at least 2 characters';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Valid email is required';
    if (password.length < 8) {
      next.password = 'Password must be at least 8 characters';
    } else if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Include uppercase, lowercase, and a number';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password });
      addToast({ title: 'Account created', message: 'Welcome to NexusBoard!', type: 'success' });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      addToast({
        title: 'Registration failed',
        message: getApiErrorMessage(err, 'Could not create account'),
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
          <h1 className="text-xl font-bold text-text-primary">Create your account</h1>
          <p className="text-xs text-text-secondary mt-1 mb-6">
            Start organizing projects with your team in real time
          </p>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Full Name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Alex Morgan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
            />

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
              autoComplete="new-password"
              placeholder="Min 8 chars, upper, lower & number"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />

            <Button type="submit" loading={submitting} className="w-full">
              Create Account
            </Button>
          </form>

          <p className="text-xs text-text-secondary text-center mt-5">
            Already have an account?{' '}
            <Link to="/login" className="text-accent font-semibold hover:underline">
              Sign in
            </Link>
          </p>
        </RaisedCard>
      </div>
    </div>
  );
}
