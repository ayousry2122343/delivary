import api from '@/lib/api-client';

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  productNameAr: string | null;
  productImageUrl: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  variantId: string | null;
  variantName: string | null;
  modifiers: { id: string; name: string; price: number }[];
  vendorId: string;
  vendorName: string;
}

export interface Cart {
  id: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  vendorId: string | null;
  vendorName: string | null;
}

export interface AddToCartPayload {
  productId: string;
  quantity: number;
  variantId?: string;
  modifierOptionIds?: string[];
}

export const cartApi = {
  get: () =>
    api.get<{ data: Cart }>('/api/v1/cart'),

  addItem: (payload: AddToCartPayload) =>
    api.post<{ data: Cart }>('/api/v1/cart/items', payload),

  updateItem: (itemId: string, quantity: number) =>
    api.patch<{ data: Cart }>(`/api/v1/cart/items/${itemId}`, { quantity }),

  removeItem: (itemId: string) =>
    api.delete<{ data: Cart }>(`/api/v1/cart/items/${itemId}`),

  clear: () =>
    api.delete('/api/v1/cart'),
};
