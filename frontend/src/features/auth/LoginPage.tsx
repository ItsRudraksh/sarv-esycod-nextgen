import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  Eye,
  EyeOff,
  FlaskConical,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { ApiError } from '../../lib/api';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Badge } from '../../components/ui/badge';
import { useLogin } from './authQueries';

interface DevPersona {
  label: string;
  role: string;
  email: string;
  password: string;
}

const DEV_PASSWORD = 'SarvDev@2026!';

const DEV_PERSONAS: DevPersona[] = [
  {
    label: 'IT Support Admin',
    role: 'ADMIN · IT Support',
    email: 'itsupport@sarvbiolabs.com',
    password: DEV_PASSWORD,
  },
  {
    label: 'QA Manager',
    role: 'MANAGER · Quality',
    email: 'qa@sarvbiolabs.com',
    password: DEV_PASSWORD,
  },
  {
    label: 'Works Manager',
    role: 'MANAGER · Production',
    email: 'works@sarvbiolabs.com',
    password: DEV_PASSWORD,
  },
  {
    label: 'Production Operator',
    role: 'EMPLOYEE · Production',
    email: 'production@sarvbiolabs.com',
    password: DEV_PASSWORD,
  },
  {
    label: 'Dispatch Viewer',
    role: 'VIEW_ONLY · Dispatch',
    email: 'dispatch@sarvbiolabs.com',
    password: DEV_PASSWORD,
  },
];

export function LoginPage() {
  const navigate = useNavigate();
  const loginMutation = useLogin();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const errorMessage =
    localError ??
    (loginMutation.error instanceof ApiError
      ? loginMutation.error.detail
      : loginMutation.error
        ? 'Unable to reach authentication server. Please verify connectivity.'
        : null);

  const isLockedError =
    loginMutation.error instanceof ApiError &&
    (loginMutation.error.status === 423 || loginMutation.error.status === 429);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError('Enter both your work email and password to sign in.');
      return;
    }

    try {
      await loginMutation.mutateAsync({ email: trimmedEmail, password });
      await navigate({ to: '/' });
    } catch {
      // Displayed in the inline error banner
    }
  }

  function applyPersona(persona: DevPersona) {
    setEmail(persona.email);
    setPassword(persona.password);
    setLocalError(null);
    loginMutation.reset();
  }

  return (
    <div className="min-h-dvh w-full bg-surface safe-area-pad lg:grid lg:grid-cols-12">
      {/* Left Brand Heritage Panel (Desktop >= 1024px) */}
      <section className="relative hidden flex-col justify-between border-r border-border bg-background p-10 lg:col-span-6 lg:flex xl:col-span-5 xl:p-12">
        <div className="space-y-8">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <FlaskConical className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
                Sarv Biolabs Private Limited
              </p>
              <p className="text-lg font-extrabold tracking-tight text-foreground">
                ESYCOD NextGen
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="h-1 w-12 rounded-full bg-sarv-cyan" aria-hidden="true" />
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-foreground">
              Clinical-grade QR serialization &amp; batch control.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              Controlled master data, 2-layer RBAC, and 21 CFR Part 11 traceability for
              Phytochemicals, Active Pharmaceutical Ingredients, and Oncology Intermediates.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs font-semibold text-muted-foreground">Manufacturing Site</p>
              <p className="mt-1 text-sm font-bold text-foreground">Kala Amb, HP</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Trilokpur Road · Est. 2005</p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs font-semibold text-muted-foreground">Corporate Office</p>
              <p className="mt-1 text-sm font-bold text-foreground">Panchkula, HR</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Quality &amp; Regulatory Ops</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Regulatory Credentials
            </p>
            <div className="flex flex-wrap gap-2">
              <Badge variant="cyan">WHO-GMP Certified</Badge>
              <Badge variant="outline">Council of Europe CEP</Badge>
              <Badge variant="outline">US DMF</Badge>
              <Badge variant="outline">ISO Quality Systems</Badge>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-border pt-6 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular">
            <span>Drug Lic: S-MNB/08/07</span>
            <span>GSTIN: 02AAICS6960Q1ZQ</span>
          </div>
          <p className="font-mono-tabular text-[11px]">
            Label Control Format: F/QA/058/02-02 · 21 CFR Part 11 Enforced
          </p>
        </div>
      </section>

      {/* Right Sign-In Column */}
      <main className="flex min-h-dvh flex-col justify-center px-4 py-8 sm:px-8 lg:col-span-6 lg:min-h-0 lg:px-12 xl:col-span-7">
        <div className="mx-auto w-full max-w-md space-y-6">
          {/* Compact Mobile / Tablet Brand Header (< 1024px) */}
          <div className="space-y-3 lg:hidden">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <FlaskConical className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
                  Sarv Biolabs Private Limited
                </p>
                <h1 className="truncate text-lg font-extrabold tracking-tight text-foreground">
                  ESYCOD NextGen
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="cyan">WHO-GMP</Badge>
              <Badge variant="outline">CEP · US DMF</Badge>
              <Badge variant="secondary">Kala Amb · Panchkula</Badge>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-background p-6 shadow-xs sm:p-8">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <ShieldCheck className="size-4" aria-hidden="true" />
                <span>Authenticated Operator Session</span>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                Sign in to ESYCOD
              </h2>
              <p className="text-sm text-muted-foreground">
                Use your Sarv Biolabs work email and password to access the workbench.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
              >
                {isLockedError ? (
                  <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold">
                    {isLockedError ? 'Account Temporarily Locked' : 'Sign-in Failed'}
                  </p>
                  <p className="text-xs leading-relaxed text-destructive/90">{errorMessage}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Work Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  placeholder="name@sarvbiolabs.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loginMutation.isPending}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loginMutation.isPending}
                    className="pr-12"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-0 top-0 inline-flex size-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="mt-2 w-full"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? 'Verifying credentials…' : 'Sign In'}
              </Button>
            </form>

            <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
              Sessions automatically lock after{' '}
              <span className="font-mono-tabular font-semibold text-foreground">15 min</span> of
              inactivity and lock accounts after{' '}
              <span className="font-mono-tabular font-semibold text-foreground">5</span> consecutive
              failed attempts.
            </p>
          </div>

          {/* Dev-only quick-fill persona bar */}
          {import.meta.env.DEV && (
            <div className="rounded-xl border border-dashed border-sarv-cyan/50 bg-background p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Dev Mode Quick-Fill Personas
                </p>
                <Badge variant="cyan" className="text-[10px]">
                  DEV ONLY
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEV_PERSONAS.map((persona) => (
                  <button
                    key={persona.email}
                    type="button"
                    onClick={() => applyPersona(persona)}
                    className="flex min-h-11 flex-col items-start justify-center rounded-lg border border-border bg-surface px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/50"
                  >
                    <span className="text-xs font-bold text-foreground">{persona.label}</span>
                    <span className="font-mono-tabular text-[11px] text-muted-foreground">
                      {persona.role}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
