export type BookStatus = 'reading' | 'completed' | 'paused';

export interface Book {
  id: string;
  user_id: string;
  title: string;
  author: string;
  total_pages: number;
  current_page: number;
  status: BookStatus;
  /** Calendar date in YYYY-MM-DD format */
  started_at: string;
  cover_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookCoverSearchResult {
  title: string;
  author: string;
  total_pages: number | null;
  cover_url: string;
  source: 'google_books' | 'open_library';
}

export interface BookQuote {
  id: string;
  book_id: string;
  user_id: string;
  content: string;
  page_number: number | null;
  created_at: string;
  updated_at: string;
}

export interface CreateBookRequest {
  title: string;
  author: string;
  total_pages: number;
  current_page?: number;
  status?: BookStatus;
  started_at?: string;
  cover_url?: string | null;
}

export interface UpdateBookRequest {
  title?: string;
  author?: string;
  total_pages?: number;
  current_page?: number;
  status?: BookStatus;
  started_at?: string;
  cover_url?: string | null;
}

export interface CreateBookQuoteRequest {
  book_id: string;
  content: string;
  page_number?: number | null;
}

export interface UpdateBookQuoteRequest {
  content?: string;
  page_number?: number | null;
}
