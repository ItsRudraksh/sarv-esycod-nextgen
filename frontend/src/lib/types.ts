export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string>;
}

export type UserGroupCode = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'VIEW_ONLY' | (string & {});

export interface UserProfile {
  id: number;
  email: string;
  displayName: string;
  groupId: number;
  groupCode: UserGroupCode;
  groupName: string;
  departmentId: number | null;
  departmentName: string | null;
  canApproveProduct: boolean;
  canApproveCustomer: boolean;
  canAddChecklist: boolean;
  canPrintPacking: boolean;
  canPrintLabel: boolean;
  canApproveCoa: boolean;
  isActive: boolean;
  expireOn: string | null;
}

export interface UserRecord extends UserProfile {
  failedLoginAttempts: number;
  lockedUntil: string | null;
}

export interface UserCreatePayload {
  email: string;
  displayName: string;
  password: string;
  groupId: number;
  departmentId: number | null;
  canApproveProduct: boolean;
  canApproveCustomer: boolean;
  canAddChecklist: boolean;
  canPrintPacking: boolean;
  canPrintLabel: boolean;
  canApproveCoa: boolean;
  isActive: boolean;
  expireOn: string | null;
}

export interface UserUpdatePayload {
  email: string;
  displayName: string;
  password?: string;
  groupId: number;
  departmentId: number | null;
  canApproveProduct: boolean;
  canApproveCustomer: boolean;
  canAddChecklist: boolean;
  canPrintPacking: boolean;
  canPrintLabel: boolean;
  canApproveCoa: boolean;
  isActive: boolean;
  expireOn: string | null;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ReauthPayload {
  password: string;
}

export interface ReauthResponse {
  verified: boolean;
}

export interface PendingQaBatchItem {
  id: number;
  batchNo: string;
  productCode: string;
  productName: string;
  containerCount: number;
  submittedAt: string | null;
  mfgDate?: string | null;
}

export interface RecentSignatureItem {
  id: number;
  entityType: string;
  entityId: string;
  actionType: string;
  actorName: string;
  actorEmail: string;
  meaning: string;
  signedAt: string;
}

export interface DashboardSummary {
  manufacturers: number;
  categories: number;
  productTypes: number;
  uoms: number;
  products: number;
  users: number;
  batches: number;
  batchesForProduction?: number;
  batchesForQa?: number;
  batchesApproved?: number;
  batchesVerified?: number;
  batchesScrapped?: number;
  checklists?: number;
  activeChecklists?: number;
  totalAuditEvents?: number;
  auditEventsLast24h?: number;
  totalPrintEvents?: number;
  reprintEvents?: number;
  verificationsLast24h?: number;
  totalMatchedVerifications?: number;
  totalFailedVerifications?: number;
  totalElectronicSignatures?: number;
  pendingQaQueue?: PendingQaBatchItem[];
  recentSignatures?: RecentSignatureItem[];
}

export interface Manufacturer {
  id: number;
  name: string;
  drugLicenseNo: string | null;
  gstNo: string | null;
  gs1CompanyPrefix: string | null;
  labelFormatNo: string | null;
  packingFormatNo: string | null;
  checklistFormatNo: string | null;
  address: string | null;
  contactNo: string | null;
  email: string | null;
  website: string | null;
  remarks: string | null;
  isActive: boolean;
}

export type ManufacturerPayload = Omit<Manufacturer, 'id'>;

export interface Department {
  id: number;
  code: string;
  name: string;
}

export interface UserGroup {
  id: number;
  code: UserGroupCode;
  name: string;
  description: string | null;
}

export interface Category {
  id: number;
  name: string;
  remarks: string | null;
}

export type CategoryPayload = Omit<Category, 'id'>;

export interface ProductType {
  id: number;
  name: string;
  brandName: string | null;
  remarks: string | null;
}

export type ProductTypePayload = Omit<ProductType, 'id'>;

export interface Uom {
  id: number;
  code: string;
  description: string | null;
  remarks: string | null;
  isActive: boolean;
}

export type UomPayload = Omit<Uom, 'id'>;

export interface Product {
  id: number;
  code: string;
  name: string;
  typeId: number | null;
  typeName: string | null;
  categoryId: number | null;
  categoryName: string | null;
  uomId: number | null;
  uomCode: string | null;
  manufacturerId: number | null;
  manufacturerName: string | null;
  upic: string | null;
  casNo: string | null;
  ndcNo: string | null;
  drugLicNo: string | null;
  market: string | null;
  revisionNo: string | null;
  storage: string | null;
  remarks: string | null;
  approvedByName: string | null;
  approvedOn: string | null;
}

export interface ProductPayload {
  code: string;
  name: string;
  typeId: number | null;
  categoryId: number | null;
  uomId: number | null;
  manufacturerId: number | null;
  casNo: string | null;
  ndcNo: string | null;
  drugLicNo: string | null;
  market: string | null;
  revisionNo: string | null;
  storage: string | null;
  remarks: string | null;
}

/* ==========================================================================
 * Phase 2 — Batch Lifecycle, Containers, QA Checklists & 21 CFR Part 11
 * ========================================================================== */

/** 1=For Production, 2=For QA, 3=Approved, 4=Verified, 5=Scrapped */
export type BatchStatusCode = 1 | 2 | 3 | 4 | 5;

/** 1=Stainless Steel, 2=HDPE, 3=LDPE, 4=Sample Pouch, 5=Corrugated Box, 6=Aluminium Canister */
export type ContainerTypeCode = 1 | 2 | 3 | 4 | 5 | 6;

export type ChecklistInputType = 'YES_NO_NA' | 'DROPDOWN' | 'MULTI_CHOICE';

export const BATCH_STATUS_META: Record<
  BatchStatusCode,
  {
    label: string;
    shortLabel: string;
    badgeVariant: 'secondary' | 'warning' | 'success' | 'cyan' | 'destructive';
  }
> = {
  1: { label: 'For Production', shortLabel: 'Production', badgeVariant: 'secondary' },
  2: { label: 'For QA Review', shortLabel: 'For QA', badgeVariant: 'warning' },
  3: { label: 'QA Approved', shortLabel: 'Approved', badgeVariant: 'success' },
  4: { label: 'Verified', shortLabel: 'Verified', badgeVariant: 'cyan' },
  5: { label: 'Scrapped', shortLabel: 'Scrapped', badgeVariant: 'destructive' },
};

export const CONTAINER_TYPE_LABELS: Record<ContainerTypeCode, string> = {
  1: 'Stainless Steel',
  2: 'HDPE Drum',
  3: 'LDPE Bag',
  4: 'Sample Pouch',
  5: 'Corrugated Box',
  6: 'Aluminium Canister',
};

export interface BatchSummary {
  id: number;
  batchNo: string;
  isLot: boolean;
  productId: number;
  productCode: string;
  productName: string;
  mfgDate: string;
  expiryDate: string | null;
  retestDate: string | null;
  batchSize: number;
  uomPrecision: number;
  status: BatchStatusCode;
  containerCount: number;
  saleorderNo: string | null;
  customerName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BatchContainer {
  id: number;
  batchId: number;
  containerType: ContainerTypeCode;
  sealNo: string | null;
  uomId: number;
  uomCode: string | null;
  containerNo: string;
  containerSize: string | null;
  containerArNo: string | null;
  tareWeight: number;
  grossWeight: number;
  netWeight: number;
  grossWeightQa: number | null;
  gwqDeviation: number | null;
  gwqWithinTolerance: boolean | null;
  innerBag: string | null;
  middleBag: string | null;
  outerBag: string | null;
  sscc: string;
  isApproved: boolean;
  isScrapped: boolean;
  scrapReason: string | null;
}

export interface ChecklistTemplate {
  id: number;
  name: string;
  description: string | null;
  inputType: ChecklistInputType;
  options: string[] | null;
  remarks: string | null;
  isActive: boolean;
}

export interface ChecklistTemplatePayload {
  name: string;
  description?: string | null;
  inputType: ChecklistInputType;
  options?: string[] | null;
  remarks?: string | null;
  isActive?: boolean;
}

export interface BatchChecklistItem {
  checklistId: number;
  name: string;
  description: string | null;
  inputType: ChecklistInputType;
  options: string[] | null;
  value: string | string[] | null;
  remarks: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
}

export interface ElectronicSignature {
  id: number;
  actorName: string;
  actorEmail: string;
  actionType: string;
  meaning: string;
  reason: string | null;
  recordSha256: string;
  signedAt: string;
}

export interface BatchDetail extends BatchSummary {
  balanceNo: string | null;
  leastCount: number | null;
  controlledRoom: boolean;
  storageCondition: string | null;
  totalDispatchQty: number | null;
  specimenCopy: boolean;
  labelCopy: number;
  outerLabel: boolean;
  remarks: string | null;
  prodApprovedByName: string | null;
  prodApprovedAt: string | null;
  qaApprovedByName: string | null;
  qaApprovedAt: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  scrappedByName: string | null;
  scrappedAt: string | null;
  scrapReason: string | null;
  containers: BatchContainer[];
  checklistResponses: BatchChecklistItem[];
  signatures: ElectronicSignature[];
}

export interface CreateUpdateBatchContainerInput {
  id?: number;
  containerType: ContainerTypeCode;
  sealNo?: string | null;
  uomId: number;
  containerNo: string;
  containerSize?: string | null;
  containerArNo?: string | null;
  tareWeight: number;
  grossWeight: number;
  innerBag?: string | null;
  middleBag?: string | null;
  outerBag?: string | null;
}

export interface CreateUpdateBatchPayload {
  productId: number;
  batchNo: string;
  isLot: boolean;
  mfgDate: string;
  expiryDate?: string | null;
  retestDate?: string | null;
  batchSize: number;
  balanceNo?: string | null;
  leastCount?: number | null;
  uomPrecision: number;
  controlledRoom: boolean;
  storageCondition?: string | null;
  saleorderNo?: string | null;
  customerName?: string | null;
  totalDispatchQty?: number | null;
  specimenCopy?: boolean;
  labelCopy: number;
  outerLabel?: boolean;
  remarks?: string | null;
  containers: CreateUpdateBatchContainerInput[];
}

export interface BatchFilterParams {
  status?: BatchStatusCode | '';
  productId?: number | '';
  q?: string;
  fromDate?: string;
  toDate?: string;
}

export interface ESignaturePayload {
  password: string;
  meaning: string;
  reason?: string;
}

export interface QaContainerUpdateInput {
  id: number;
  grossWeightQa: number | null;
  sealNo: string | null;
  isApproved: boolean;
}

export interface QaContainersUpdatePayload {
  containers: QaContainerUpdateInput[];
}

export interface BatchChecklistResponseInput {
  checklistId: number;
  value: string | string[];
  remarks?: string | null;
}

export interface SaveBatchChecklistsPayload {
  responses: BatchChecklistResponseInput[];
}


/* ==========================================================================
 * Phase 3 — Ed25519 Signed QR Engine, Print Center & Verification
 * ========================================================================== */

export type PrintType = 'LABEL_PDF' | 'LABEL_ZPL' | 'PACKING_SLIP';

export interface PrintEvent {
  id: number;
  batchId: number;
  printType: PrintType;
  copyNumber: number;
  isReprint: boolean;
  reprintReason: string | null;
  esigId: number | null;
  printedBy: number;
  printedByName: string;
  ipAddress: string | null;
  printedAt: string;
}

export interface PrintRequestPayload {
  printType: PrintType;
  specimenCopy?: boolean;
  password?: string;
  meaning?: string;
  reprintReason?: string;
}

export interface ContainerQrPayload {
  containerId: number;
  containerNo: string;
  sscc: string;
  qrPayload: string;
  qrSignatureB64url: string;
  qrKeyId: string;
  verifyPath: string;
}

export type QrMatchStatus = 'MATCHED' | 'MISMATCH' | 'INVALID_SIGNATURE';

export interface QrVerification {
  id: number;
  batchId: number;
  containerId: number;
  containerNo: string;
  scannedSscc: string;
  scannedUpic: string;
  scannedBatchNo: string;
  signatureValid: boolean;
  matchStatus: QrMatchStatus;
  proofSha256: string | null;
  verifiedBy: number;
  verifiedByName: string;
  ipAddress: string | null;
  verifiedAt: string;
}

export interface QrVerifyPayload {
  qrPayload: string;
  proofWebpBase64?: string;
}

export interface PublicVerifyResponse {
  valid: boolean;
  status: 'AUTHENTIC' | 'INVALID_SIGNATURE' | 'NOT_FOUND' | 'SCRAPPED';
  sscc: string;
  upic: string | null;
  batchNo: string | null;
  productName: string | null;
  productCode: string | null;
  manufacturerName: string | null;
  drugLicenseNo: string | null;
  mfgDate: string | null;
  expiryDate: string | null;
  retestDate: string | null;
  containerNo: string | null;
  containerTypeLabel: string | null;
  grossWeight: number | null;
  netWeight: number | null;
  uomCode: string | null;
  storageCondition: string | null;
  batchStatusLabel: string | null;
  keyId: string | null;
  verifiedAt: string;
}

/* ==========================================================================
 * Phase 4 — Immutable Audit Trail Explorer & Global Command Search
 * ========================================================================== */

export interface AuditEventSummary {
  id: number;
  occurredAt: string;
  actorUserId: number | null;
  actorEmail: string;
  actorName: string;
  entityType: string;
  entityId: string;
  action: string;
  ipAddress: string | null;
  requestId: string | null;
  hasBeforeState?: boolean;
  hasAfterState?: boolean;
  summary?: string | null;
}

export type AuditDiffChangeType = 'ADDED' | 'MODIFIED' | 'REMOVED' | 'UNCHANGED';

export interface AuditDiffEntry {
  field: string;
  changeType: AuditDiffChangeType;
  beforeValue: unknown;
  afterValue: unknown;
}

export interface AuditEventDetail extends AuditEventSummary {
  userAgent: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  diffs: AuditDiffEntry[];
  linkedSignatures: ElectronicSignature[];
}

export interface AuditPageResponse {
  items: AuditEventSummary[];
  nextCursorId: number | null;
  hasMore: boolean;
  totalCount: number;
  queryTimeMs?: number;
}

export interface AuditActorOption {
  email: string;
  name: string;
}

export interface AuditFilterOptions {
  entityTypes: string[];
  actions: string[];
  actors: AuditActorOption[];
}

export type GlobalSearchResultType = 'BATCH' | 'CONTAINER' | 'PRODUCT' | 'MANUFACTURER';

export interface GlobalSearchResult {
  type: GlobalSearchResultType;
  id: number;
  title: string;
  subtitle: string;
  code: string;
  status?: number | null;
  statusLabel?: string | null;
  batchId?: number | null;
  route: string;
}

export interface GlobalSearchResponse {
  query: string;
  totalHits: number;
  batches: GlobalSearchResult[];
  containers: GlobalSearchResult[];
  products: GlobalSearchResult[];
  manufacturers: GlobalSearchResult[];
}
