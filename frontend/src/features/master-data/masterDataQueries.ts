import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type {
  Category,
  CategoryPayload,
  Department,
  Manufacturer,
  ManufacturerPayload,
  Product,
  ProductPayload,
  ProductType,
  ProductTypePayload,
  Uom,
  UomPayload,
  UserCreatePayload,
  UserGroup,
  UserRecord,
  UserUpdatePayload,
} from '../../lib/types';
import { dashboardKeys } from '../dashboard/DashboardPage';

export const masterDataKeys = {
  manufacturers: ['manufacturers'] as const,
  categories: ['categories'] as const,
  productTypes: ['product-types'] as const,
  uoms: ['uoms'] as const,
  products: (q = '') => ['products', q] as const,
  productsAll: ['products'] as const,
  departments: ['departments'] as const,
  groups: ['groups'] as const,
  users: ['users'] as const,
};

export function useManufacturers() {
  return useQuery({
    queryKey: masterDataKeys.manufacturers,
    queryFn: () => apiFetch<Manufacturer[]>('/api/v1/manufacturers'),
  });
}

export function useSaveManufacturer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: ManufacturerPayload }) =>
      id
        ? apiFetch<Manufacturer>(`/api/v1/manufacturers/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : apiFetch<Manufacturer>('/api/v1/manufacturers', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.manufacturers });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useCategories() {
  return useQuery({
    queryKey: masterDataKeys.categories,
    queryFn: () => apiFetch<Category[]>('/api/v1/categories'),
  });
}

export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: CategoryPayload }) =>
      id
        ? apiFetch<Category>(`/api/v1/categories/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : apiFetch<Category>('/api/v1/categories', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.categories });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useProductTypes() {
  return useQuery({
    queryKey: masterDataKeys.productTypes,
    queryFn: () => apiFetch<ProductType[]>('/api/v1/product-types'),
  });
}

export function useSaveProductType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: ProductTypePayload }) =>
      id
        ? apiFetch<ProductType>(`/api/v1/product-types/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : apiFetch<ProductType>('/api/v1/product-types', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.productTypes });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useUoms() {
  return useQuery({
    queryKey: masterDataKeys.uoms,
    queryFn: () => apiFetch<Uom[]>('/api/v1/uoms'),
  });
}

export function useSaveUom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: UomPayload }) =>
      id
        ? apiFetch<Uom>(`/api/v1/uoms/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : apiFetch<Uom>('/api/v1/uoms', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.uoms });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useProducts(searchQuery: string) {
  return useQuery({
    queryKey: masterDataKeys.products(searchQuery),
    queryFn: () => {
      const qs = searchQuery.trim()
        ? `?q=${encodeURIComponent(searchQuery.trim())}`
        : '';
      return apiFetch<Product[]>(`/api/v1/products${qs}`);
    },
  });
}

export function useSaveProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: ProductPayload }) =>
      id
        ? apiFetch<Product>(`/api/v1/products/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : apiFetch<Product>('/api/v1/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.productsAll });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useApproveProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<Product>(`/api/v1/products/${id}/approve`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.productsAll });
    },
  });
}

export function useDepartments() {
  return useQuery({
    queryKey: masterDataKeys.departments,
    queryFn: () => apiFetch<Department[]>('/api/v1/departments'),
  });
}

export function useUserGroups() {
  return useQuery({
    queryKey: masterDataKeys.groups,
    queryFn: () => apiFetch<UserGroup[]>('/api/v1/groups'),
  });
}

export function useUsers() {
  return useQuery({
    queryKey: masterDataKeys.users,
    queryFn: () => apiFetch<UserRecord[]>('/api/v1/users'),
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UserCreatePayload) =>
      apiFetch<UserRecord>('/api/v1/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.users });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UserUpdatePayload }) =>
      apiFetch<UserRecord>(`/api/v1/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.users });
    },
  });
}

export function useUnlockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<UserRecord>(`/api/v1/users/${id}/unlock`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: masterDataKeys.users });
    },
  });
}
