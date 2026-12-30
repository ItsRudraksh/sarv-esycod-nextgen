import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  Eye,
  EyeOff,
  FlaskConical,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { ApiError } from "../../lib/api";
import { DEBUG_MODE } from "../../lib/runtimeConfig";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../components/ui/tooltip";
import { useLogin } from "./authQueries";

interface DevPersona {
  label: string;
  role: string;
  email: string;
  password: string;
}

const DEV_PASSWORD = "SarvDev@2026!";

const DEV_PERSONAS: DevPersona[] = [
  {
    label: "IT Support Admin",
    role: "Admin · IT Support",
    email: "itsupport@sarvbiolabs.com",
    password: DEV_PASSWORD,
  },
  {
    label: "QA Manager",
    role: "Manager · Quality",
    email: "qa@sarvbiolabs.com",
    password: DEV_PASSWORD,
  },
  {
    label: "Works Manager",
    role: "Manager · Production",
    email: "works@sarvbiolabs.com",
    password: DEV_PASSWORD,
  },
  {
    label: "Production Operator",
    role: "Operator · Production",
    email: "production@sarvbiolabs.com",
    password: DEV_PASSWORD,
  },
  {
    label: "Dispatch Viewer",
    role: "View Only · Dispatch",
    email: "dispatch@sarvbiolabs.com",
    password: DEV_PASSWORD,
  },
];

export function LoginPage() {
  const navigate = useNavigate();
  const loginMutation = useLogin();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const errorMessage =
    localError ??
    (loginMutation.error instanceof ApiError
      ? loginMutation.error.detail
      : loginMutation.error
        ? "Could not reach the sign-in service. Check your connection and try again."
        : null);

  const isLockedError =
    loginMutation.error instanceof ApiError &&
    (loginMutation.error.status === 423 || loginMutation.error.status === 429);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError("Enter both your work email and password to sign in.");
      return;
    }

    try {
      await loginMutation.mutateAsync({ email: trimmedEmail, password });
      await navigate({ to: "/" });
    } catch {
      // Displayed in the inline alert
    }
  }

  function applyPersona(persona: DevPersona) {
    setEmail(persona.email);
    setPassword(persona.password);
    setLocalError(null);
    loginMutation.reset();
  }

  return (
    <div className="relative min-h-dvh w-full bg-surface safe-area-pad lg:grid lg:grid-cols-12">
      {/* Top-right Theme Switcher */}
      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>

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
                ESYCOD
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="h-1 w-12 rounded-full bg-sarv-cyan" aria-hidden="true" />
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-foreground">
              Track every batch and QR label with confidence.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              Manage production batches, quality checks, and serialized container labels for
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
              <p className="mt-0.5 text-xs text-muted-foreground">Quality &amp; Regulatory</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Certifications
            </p>
            <div className="flex flex-wrap gap-2">
              <Badge variant="cyan">WHO-GMP</Badge>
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
            Label Control Format: F/QA/058/02-02 · 21 CFR Part 11 Compliant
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
                  ESYCOD
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="cyan">WHO-GMP</Badge>
              <Badge variant="outline">CEP · US DMF</Badge>
              <Badge variant="secondary">Kala Amb · Panchkula</Badge>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <ShieldCheck className="size-4" aria-hidden="true" />
                <span>Secure Staff Sign-In</span>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                Sign in to ESYCOD
              </h2>
              <p className="text-sm text-muted-foreground">
                Enter your Sarv Biolabs work email and password.
              </p>
            </div>

            {errorMessage && (
              <Alert variant="destructive" className="mt-5">
                {isLockedError ? (
                  <Lock className="size-4" aria-hidden="true" />
                ) : (
                  <AlertCircle className="size-4" aria-hidden="true" />
                )}
                <AlertTitle>
                  {isLockedError ? "Account temporarily locked" : "Sign-in failed"}
                </AlertTitle>
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Work email</Label>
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
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loginMutation.isPending}
                    className="pr-11"
                    required
                  />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-0 top-0 inline-flex h-9 w-10 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      {showPassword ? "Hide password" : "Show password"}
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>

              <Button
                type="submit"
                className="mt-2 w-full"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? "Signing in…" : "Sign in"}
              </Button>
            </form>

            <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
              Sessions lock automatically after{" "}
              <span className="font-mono-tabular font-semibold text-foreground">15 min</span> of
              inactivity. Accounts lock after{" "}
              <span className="font-mono-tabular font-semibold text-foreground">5</span> failed
              attempts.
            </p>
          </div>

          {/* Dev-only quick-fill persona bar */}
          {DEBUG_MODE && (
            <div className="rounded-xl border border-dashed border-sarv-cyan/50 bg-card p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Quick-fill test accounts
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
