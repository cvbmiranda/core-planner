export interface ShoppingList {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ShoppingItem {
  id: string;
  list_id: string;
  user_id: string;
  name: string;
  category: string;
  quantity: string;
  checked: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateShoppingListRequest {
  title: string;
}

export interface CreateShoppingItemRequest {
  list_id: string;
  name: string;
  category: string;
  quantity?: string;
}

export interface UpdateShoppingItemRequest {
  name?: string;
  category?: string;
  quantity?: string;
  checked?: boolean;
}
