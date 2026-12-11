import { useParams, useSearch } from "@tanstack/react-router";
import { FlaskConical, ShieldAlert, ShieldCheck } from "lucide-react";
import { formatDate, formatDateTime } from "../../lib/utils";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { usePublicVerify } from "../print/printQueries";

export function PublicVerifyPage() {
  const params = useParams({ strict: false }) as { sscc?: string };
  const search = useSearch({ strict: false }) as { s?: string };

  const sscc = (params.sscc ?? "").trim();
  const sig = (search.s ?? "").trim();

  const query = usePublicVerify(sscc, sig);
  const data = query.data;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-surface px-4 py-8 safe-area-top safe-area-bottom">
      <div className="w-full max-w-2xl space-y-5">
        {/* Sarv Biolabs Public Brand Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <FlaskConical className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">
                Sarv Biolabs Authenticity Check
              </h1>
              <p className="text-xs text-muted-foreground">
                WHO-GMP · Council of Europe CEP · US DMF Product Verification
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="cyan" className="hidden text-xs sm:inline-flex">
              Official Portal
            </Badge>
            <ThemeToggle />
          </div>
        </div>

        {query.isLoading && (
          <Card>
            <CardHeader className="space-y-2">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-5/6" />
            </CardHeader>
            <CardContent className="grid gap-4 pt-2 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-36" />
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {query.isError && (
          <Alert variant="destructive">
            <ShieldAlert className="size-4" aria-hidden="true" />
            <AlertTitle>Verification unavailable</AlertTitle>
            <AlertDescription>
              We couldn&apos;t reach the verification service right now. Please try again in a
              moment.
            </AlertDescription>
          </Alert>
        )}

        {data && (
          <Card
            className={
              data.valid
                ? "gap-0 overflow-hidden border-success/40 py-0"
                : "gap-0 overflow-hidden border-destructive/40 py-0"
            }
          >
            <CardHeader
              className={
                data.valid
                  ? "border-b border-success/20 bg-success-soft/60 py-5"
                  : "border-b border-destructive/20 bg-destructive-soft/60 py-5"
              }
            >
              <div className="flex items-start gap-3">
                {data.valid ? (
                  <ShieldCheck className="mt-0.5 size-7 shrink-0 text-success" />
                ) : (
                  <ShieldAlert className="mt-0.5 size-7 shrink-0 text-destructive" />
                )}
                <div className="space-y-1">
                  <CardTitle className="text-lg">
                    {data.valid
                      ? "Authentic container verified"
                      : `Verification failed (${data.status})`}
                  </CardTitle>
                  <CardDescription>
                    {data.valid
                      ? "This container label matches Sarv Biolabs manufacturing records."
                      : "This label could not be verified or the container has been retired. Contact Quality Assurance before use."}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="grid gap-4 py-6 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Container Code (SSCC)</p>
                <p className="font-mono-tabular font-semibold text-primary">
                  {data.sscc || sscc}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Product Code (UPIC)</p>
                <p className="font-mono-tabular font-semibold">{data.upic ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Product</p>
                <p className="font-semibold">{data.productName ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Batch Number</p>
                <p className="font-mono-tabular font-semibold">{data.batchNo ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Manufacturer</p>
                <p className="font-medium">{data.manufacturerName ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Drug Licence</p>
                <p className="font-mono-tabular">{data.drugLicenseNo ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Manufactured / Expiry</p>
                <p className="font-mono-tabular">
                  {formatDate(data.mfgDate)} / {formatDate(data.expiryDate ?? data.retestDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Container &amp; Net Weight</p>
                <p className="font-mono-tabular">
                  {data.containerNo
                    ? `${data.containerNo} (${data.containerTypeLabel ?? ""})`
                    : "—"}
                  {data.netWeight !== null
                    ? ` · Net ${data.netWeight} ${data.uomCode ?? ""}`
                    : ""}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-muted-foreground">Storage Condition</p>
                <p>{data.storageCondition ?? "—"}</p>
              </div>
              <div className="border-t border-border pt-3 text-xs text-muted-foreground sm:col-span-2">
                Verified at <span className="font-mono-tabular">{formatDateTime(data.verifiedAt)}</span>{" "}
                · Signature ID: <span className="font-mono-tabular">{data.keyId ?? "—"}</span>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
