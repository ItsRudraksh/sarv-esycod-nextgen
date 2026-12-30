import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { PwaUpdatePrompt } from "./components/PwaUpdatePrompt";
import { ThemeProvider, applyInitialTheme } from "./components/ThemeProvider";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";
import { createAppRouter } from "./router";
import "./index.css";

applyInitialTheme();

// In dev mode, proactively unregister any stale PWA service workers left over
// from prior production/preview builds so cached bundles never hijack -MaxPhase demos.
if (import.meta.env.DEV && typeof window !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      registrations.forEach((registration) => {
        void registration.unregister();
      });
    })
    .catch(() => {});

  if ("caches" in window) {
    caches
      .keys()
      .then((keys) => {
        keys
          .filter((k) => k.includes("workbox") || k.includes("precache"))
          .forEach((k) => {
            void caches.delete(k);
          });
      })
      .catch(() => {});
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const router = createAppRouter(queryClient);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <TooltipProvider delayDuration={250}>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
          <Toaster position="bottom-right" richColors closeButton />
          {!import.meta.env.DEV && <PwaUpdatePrompt />}
        </QueryClientProvider>
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
