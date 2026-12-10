import { useParams, useSearch } from '@tanstack/react-router';
import { FlaskConical, ShieldAlert, ShieldCheck } from 'lucide-react';
import { formatDate, formatDateTime } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { usePublicVerify } from '../print/printQueries';

export function PublicVerifyPage() {
  const params = useParams({ strict: false }) as { sscc?: string };
  const search = useSearch({ strict: false }) as { s?: string };

  const sscc = (params.sscc ?? '').trim();
  const sig = (search.s ?? '').trim();

  const query = usePublicVerify(sscc, sig);
  const data = query.data;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-surface px-4 py-8 safe-area-top safe-area-bottom">
      <div className="w-full max-w-2xl space-y-5">
        {/* Sarv Biolabs Public Brand Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <FlaskConical className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Sarv Biolabs Authenticity Portal</h1>
              <p className="text-xs text-muted-foreground">
                WHO-GMP • Council of Europe CEP • US DMF Traceability Verification
              </p>
            </div>
          </div>
          <Badge variant="outline" className="font-mono text-xs">
            Ed25519 VER=2
          </Badge>
        </div>

        {query.isLoading && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Verifying cryptographic Ed25519 signature for <span className="font-mono">{sscc}</span>…
            </CardContent>
          </Card>
        )}

        {query.isError && (
          <Card className="border-destructive/40">
            <CardContent className="flex items-center gap-3 p-6 text-destructive">
              <ShieldAlert className="size-6 shrink-0" />
              <p className="text-sm font-medium">Unable to reach verification service. Please retry.</p>
            </CardContent>
          </Card>
        )}

        {data && (
          <Card className={data.valid ? 'border-emerald-300' : 'border-destructive/40'}>
            <CardHeader className={data.valid ? 'bg-emerald-50/70' : 'bg-destructive-soft/60'}>
              <div className="flex items-start gap-3">
                {data.valid ? (
                  <ShieldCheck className="mt-0.5 size-7 shrink-0 text-emerald-600" />
                ) : (
                  <ShieldAlert className="mt-0.5 size-7 shrink-0 text-destructive" />
                )}
                <div className="space-y-1">
                  <CardTitle className="text-lg">
                    {data.valid
                      ? 'Authentic Pharmaceutical Container Verified'
                      : `Verification Failed (${data.status})`}
                  </CardTitle>
                  <CardDescription>
                    {data.valid
                      ? 'The Ed25519 digital signature matches the manufacturer record for this container.'
                      : 'This label signature could not be authenticated or the container has been scrapped. Do not use without QA confirmation.'}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="grid gap-4 pt-5 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">SSCC</p>
                <p className="font-mono font-semibold text-primary">{data.sscc || sscc}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">UPIC</p>
                <p className="font-mono font-semibold">{data.upic ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">API / Product</p>
                <p className="font-semibold">{data.productName ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Batch Number</p>
                <p className="font-mono font-semibold">{data.batchNo ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Manufacturer</p>
                <p className="font-medium">{data.manufacturerName ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Drug Licence</p>
                <p className="font-mono">{data.drugLicenseNo ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Mfg / Expiry Date</p>
                <p className="font-mono">
                  {formatDate(data.mfgDate)} / {formatDate(data.expiryDate ?? data.retestDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Container &amp; Weights</p>
                <p className="font-mono">
                  {data.containerNo ? `${data.containerNo} (${data.containerTypeLabel ?? ''})` : '—'}
                  {data.netWeight !== null ? ` • Net ${data.netWeight} ${data.uomCode ?? ''}` : ''}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-muted-foreground">Storage Condition</p>
                <p>{data.storageCondition ?? '—'}</p>
              </div>
              <div className="border-t border-border pt-3 text-xs text-muted-foreground sm:col-span-2">
                Checked at <span className="font-mono">{formatDateTime(data.verifiedAt)}</span> • Key ID:{' '}
                <span className="font-mono">{data.keyId ?? '—'}</span>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
