import { Link } from "@tanstack/react-router";
import { ArrowLeft, Compass, LayoutDashboard, Layers } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function NotFoundPage() {
  return (
    <div className="safe-area-pad flex min-h-dvh flex-col bg-surface text-foreground">
      <header className="flex items-center justify-between border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-extrabold text-primary-foreground shadow-xs">
            SB
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-foreground">
              ESYCOD
            </div>
            <div className="text-[11px] font-medium text-muted-foreground">
              Sarv Biolabs
            </div>
          </div>
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-border shadow-sm">
          <CardHeader className="flex flex-col items-center gap-2 text-center">
            <div className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-sarv-cyan-soft text-primary">
              <Compass className="size-7" aria-hidden="true" />
            </div>
            <Badge variant="cyan" className="font-mono-tabular">
              Error 404
            </Badge>
            <CardTitle className="text-2xl font-bold tracking-tight">
              Page not found
            </CardTitle>
            <CardDescription className="max-w-sm text-sm leading-relaxed">
              The link you opened doesn&apos;t match an active screen in ESYCOD.
              It may have been moved, or the address has a typo.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 pt-1">
            <Button asChild className="w-full">
              <Link to="/">
                <LayoutDashboard className="size-4" aria-hidden="true" />
                Go to Dashboard
              </Link>
            </Button>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button asChild variant="outline" className="w-full">
                <Link to="/batches">
                  <Layers className="size-4" aria-hidden="true" />
                  View Batches
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => window.history.back()}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Go back
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>

      <footer className="border-t border-border bg-background px-4 py-3 text-center text-xs text-muted-foreground">
        M/s Sarv Biolabs Private Limited · Kala Amb, Himachal Pradesh
      </footer>
    </div>
  );
}
