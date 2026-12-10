import { useQuery } from '@tanstack/react-query';

interface HealthResponse {
  service: string;
  status: string;
  timestamp: string;
}

export function App() {
  const { data, isLoading, isError } = useQuery<HealthResponse>({
    queryKey: ['system', 'health'],
    queryFn: async () => {
      const res = await fetch('/api/v1/health');
      if (!res.ok) throw new Error('API unreachable');
      return res.json();
    },
  });

  return (
    <main className="@container safe-area-pad min-h-dvh p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <section className="rounded-xl border border-border bg-white p-6 shadow-xs">
        <h1 className="text-xl @md:text-2xl font-semibold tracking-tight">
          ESYCOD NextGen — Platform Ready
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Native Windows Dev Stack: Spring Boot 4.2 + PostgreSQL 18 + Vite + React 19 + Tailwind v4 + TanStack
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
          <span className="font-medium">Backend API Status:</span>
          {isLoading && <span>Checking...</span>}
          {isError && <span className="text-red-600 font-semibold">Offline (start Spring Boot on :8080)</span>}
          {data && (
            <span className="text-emerald-700 font-semibold">
              {data.status} ({data.service})
            </span>
          )}
        </div>
      </section>
    </main>
  );
}
