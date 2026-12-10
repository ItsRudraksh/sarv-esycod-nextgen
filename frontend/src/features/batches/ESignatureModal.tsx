import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, KeyRound, ShieldCheck } from 'lucide-react';
import { ApiError } from '../../lib/api';
import type { ESignaturePayload } from '../../lib/types';
import { useCurrentUser } from '../auth/authQueries';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';

export type ESignatureActionType = 'submit-qa' | 'approve' | 'scrap' | 'reprint';

export interface ESignatureModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionType: ESignatureActionType;
  batchNo: string;
  productName?: string;
  isSubmitting: boolean;
  onConfirm: (payload: ESignaturePayload) => Promise<void>;
}

const ACTION_CONFIG: Record<
  ESignatureActionType,
  {
    title: string;
    badgeLabel: string;
    badgeVariant: 'cyan' | 'success' | 'destructive';
    meaning: string;
    confirmLabel: string;
    reasonRequired: boolean;
    reasonPlaceholder: string;
  }
> = {
  'submit-qa': {
    title: 'Submit Batch for QA Review',
    badgeLabel: 'Production Sign-Off',
    badgeVariant: 'cyan',
    meaning:
      'I attest that batch production records, container weights, and tare/gross entries are complete and accurate for QA review.',
    confirmLabel: 'Sign & Submit for QA',
    reasonRequired: false,
    reasonPlaceholder: 'Optional handover notes for Quality Assurance…',
  },
  approve: {
    title: 'QA Approve Batch',
    badgeLabel: 'QA Release Signature',
    badgeVariant: 'success',
    meaning:
      'I have verified all container QA weights, seals, and checklist responses, and approve this batch under 21 CFR Part 11.',
    confirmLabel: 'Sign & Approve Batch',
    reasonRequired: false,
    reasonPlaceholder: 'Optional QA release remarks…',
  },
  scrap: {
    title: 'Scrap Batch',
    badgeLabel: 'Irreversible Action',
    badgeVariant: 'destructive',
    meaning:
      'I authorize permanently scrapping this batch and all associated containers. This transition cannot be reversed.',
    confirmLabel: 'Sign & Scrap Batch',
    reasonRequired: true,
    reasonPlaceholder: 'Provide mandatory deviation / scrap justification…',
  },
  reprint: {
    title: 'Authorize Controlled Label Reprint',
    badgeLabel: 'Reprint Control Signature',
    badgeVariant: 'destructive',
    meaning:
      'I authorize this controlled reprint under 21 CFR Part 11 and attest that the documented reason is accurate.',
    confirmLabel: 'Sign & Download Reprint',
    reasonRequired: true,
    reasonPlaceholder: 'Mandatory reprint reason (e.g., damaged drum label, printer ribbon jam)…',
  },
};

export function ESignatureModal({
  open,
  onOpenChange,
  actionType,
  batchNo,
  productName,
  isSubmitting,
  onConfirm,
}: ESignatureModalProps) {
  const { data: user } = useCurrentUser();
  const config = ACTION_CONFIG[actionType];

  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPassword('');
      setReason('');
      setErrorMessage(null);
      setErrorTitle(null);
    }
  }, [open, actionType, batchNo]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setErrorTitle(null);

    if (!password.trim()) {
      setErrorTitle('Authentication Required');
      setErrorMessage('Re-enter your account password to execute this electronic signature.');
      return;
    }

    if (config.reasonRequired && !reason.trim()) {
      setErrorTitle('Justification Required');
      setErrorMessage('A written reason is mandatory before scrapping a batch.');
      return;
    }

    try {
      await onConfirm({
        password,
        meaning: config.meaning,
        reason: reason.trim() || undefined,
      });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorTitle(err.title || `Error ${err.status}`);
        const fieldDetails = err.fieldErrors
          ? Object.values(err.fieldErrors).join(' ')
          : '';
        setErrorMessage(fieldDetails ? `${err.detail} ${fieldDetails}` : err.detail);
      } else {
        setErrorTitle('Signature Failed');
        setErrorMessage('Unable to record electronic signature. Please try again.');
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Badge variant={config.badgeVariant}>{config.badgeLabel}</Badge>
            <span className="font-mono-tabular text-xs font-semibold text-muted-foreground">
              21 CFR Part 11
            </span>
          </div>
          <DialogTitle className="flex items-center gap-2">
            {actionType === 'scrap' ? (
              <AlertTriangle className="size-5 shrink-0 text-destructive" aria-hidden="true" />
            ) : (
              <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />
            )}
            <span>{config.title}</span>
          </DialogTitle>
          <DialogDescription>
            Batch{' '}
            <span className="font-mono-tabular font-semibold text-foreground">{batchNo}</span>
            {productName ? ` — ${productName}` : ''}
          </DialogDescription>
        </DialogHeader>

        {/* Legal Attestation Block */}
        <div className="mt-4 rounded-xl border border-border bg-surface p-3.5 text-xs leading-relaxed">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Signature Meaning (Immutable Record)
          </p>
          <p className="mt-1 font-medium text-foreground">{config.meaning}</p>
          {user && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
              <span>
                Signer: <strong className="text-foreground">{user.displayName}</strong>
              </span>
              <span className="font-mono-tabular">{user.email}</span>
            </div>
          )}
        </div>

        {/* RFC 9457 Error Banner */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-xs text-destructive"
          >
            {errorTitle && <p className="font-bold">{errorTitle}</p>}
            <p className="mt-0.5 leading-relaxed">{errorMessage}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="esig-password" className="flex items-center gap-1.5">
              <KeyRound className="size-3.5 text-primary" aria-hidden="true" />
              Re-enter Account Password *
            </Label>
            <Input
              id="esig-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password to sign"
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="esig-reason">
              Reason / Remarks {config.reasonRequired ? '*' : '(Optional)'}
            </Label>
            <Textarea
              id="esig-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={config.reasonPlaceholder}
              disabled={isSubmitting}
              required={config.reasonRequired}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={actionType === 'scrap' ? 'destructive' : 'default'}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Signing…' : config.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
