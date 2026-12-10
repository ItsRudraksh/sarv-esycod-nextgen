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

export interface DashboardSummary {
  manufacturers: number;
  categories: number;
  productTypes: number;
  uoms: number;
  products: number;
  users: number;
  batches: number;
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
