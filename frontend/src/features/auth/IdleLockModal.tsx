import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { AlertCircle, Lock, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api';
import type { UserProfile } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { useLogout, useReauth } from './authQueries';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  'mousemove',
  'keydown',
  'pointerdown',
  'scroll',
  'touchstart',
];

interface IdleLockModalProps {
  user: UserProfile;
}

export function IdleLockModal({ user }: IdleLockModalProps) {
  const navigate = useNavigate();
  const reauthMutation = useReauth();
  const logoutMutation = useLogout();

  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    function resetTimer() {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setLocked(true);
      }, IDLE_TIMEOUT_MS);
    }

    if (locked) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    resetTimer();
    for (const evt of ACTIVITY_EVENTS) {
      window.addEventListener(evt, resetTimer, { passive: true });
    }

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      for (const evt of ACTIVITY_EVENTS) {
        window.removeEventListener(evt, resetTimer);
      }
    };
  }, [locked]);

  async function handleUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText(null);

    if (!password) {
      setErrorText('Enter your password to resume your session.');
      return;
    }

    try {
      const result = await reauthMutation.mutateAsync({ password });
      if (result.verified) {
        setPassword('');
        setLocked(false);
        toast.success('Session unlocked');
      } else {
        setErrorText('Password verification failed. Please try again.');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorText(err.detail);
      } else {
        setErrorText('Could not verify credentials. Please try again.');
      }
    }
  }

  async function handleSignOut() {
    await logoutMutation.mutateAsync();
    setLocked(false);
    await navigate({ to: '/login' });
  }

  return (
    <Dialog open={locked} onOpenChange={() => undefined}>
      <DialogContent
        hideCloseButton
        className="max-w-md"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="pr-0">
          <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-sarv-cyan-soft text-primary">
            <Lock className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle>Session Locked Due to Inactivity</DialogTitle>
          <DialogDescription>
            For 21 CFR Part 11 compliance, your workstation locked after 15 minutes of inactivity.
            Re-enter your password to continue as{' '}
            <span className="font-semibold text-foreground">{user.displayName}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-xs text-muted-foreground">
          Signed in as <span className="font-mono-tabular font-medium text-foreground">{user.email}</span>
        </div>

        {errorText && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{errorText}</span>
          </div>
        )}

        <form onSubmit={handleUnlock} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="idle-reauth-password">Password</Label>
            <Input
              id="idle-reauth-password"
              type="password"
              autoComplete="current-password"
              placeholder="Re-enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={reauthMutation.isPending}
              autoFocus
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={handleSignOut}
              disabled={logoutMutation.isPending}
            >
              <LogOut className="size-4" />
              Sign out
            </Button>
            <Button type="submit" disabled={reauthMutation.isPending}>
              {reauthMutation.isPending ? 'Verifying…' : 'Unlock Session'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
