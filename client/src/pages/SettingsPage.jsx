import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';
import { RaisedCard } from '../components/common/Card';
import { Input } from '../components/common/FormControls';
import { Button } from '../components/common/Button';
import { Avatar } from '../components/common/Feedback';

const AVATAR_COLORS = ['#635BDB', '#3B82F6', '#16A579', '#E5A23B', '#E45D69'];

export default function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#635BDB');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      addToast({ title: 'Name must be at least 2 characters', type: 'warning' });
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ name: name.trim(), avatarColor });
      addToast({ title: 'Profile updated', type: 'success' });
    } catch (err) {
      addToast({ title: 'Update failed', message: getApiErrorMessage(err), type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Settings</h1>
        <p className="text-xs text-text-secondary mt-0.5">
          Manage your profile and workspace appearance
        </p>
      </div>

      <RaisedCard className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar user={{ name, avatarColor }} size="lg" />
          <div>
            <p className="text-sm font-semibold text-text-primary">{user?.name}</p>
            <p className="text-xs text-text-secondary">{user?.email}</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Display Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div>
            <p className="text-xs font-semibold text-text-secondary mb-2">Avatar Color</p>
            <div className="flex items-center gap-3">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Select color ${color}`}
                  onClick={() => setAvatarColor(color)}
                  style={{ backgroundColor: color }}
                  className={`w-8 h-8 rounded-full transition-transform ${
                    avatarColor === color ? 'ring-2 ring-offset-2 ring-accent scale-110' : ''
                  }`}
                />
              ))}
            </div>
          </div>

          <Button type="submit" loading={saving}>
            Save Profile
          </Button>
        </form>
      </RaisedCard>

      <RaisedCard className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">Appearance</h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Current theme: <span className="capitalize font-medium">{theme}</span>
          </p>
        </div>
        <Button variant="secondary" onClick={toggleTheme}>
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-warning" />
              Switch to Light
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-accent" />
              Switch to Dark
            </>
          )}
        </Button>
      </RaisedCard>
    </div>
  );
}
