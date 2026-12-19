import type {
  Book,
  BookQuote,
  CreateBookQuoteRequest,
  CreateBookRequest,
  UpdateBookQuoteRequest,
  UpdateBookRequest,
} from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

async function request<T>(
  path: string,
  options: RequestInit & { token: string }
): Promise<T> {
  const { token, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  if (rest.body !== undefined && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  reqHeaders.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: reqHeaders,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as
    | { message?: string }
    | null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.message ?? `Erro na requisição (${response.status})`
    );
  }

  return payload as T;
}

export async function fetchBooks(token: string): Promise<Book[]> {
  const data = await request<{ books: Book[] }>('/reading/books', { token });
  return data.books;
}

export async function createBookApi(
  token: string,
  input: CreateBookRequest
): Promise<Book> {
  const data = await request<{ book: Book }>('/reading/books', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.book;
}

export async function updateBookApi(
  token: string,
  bookId: string,
  input: UpdateBookRequest
): Promise<Book> {
  const data = await request<{ book: Book }>(`/reading/books/${bookId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.book;
}

export async function deleteBookApi(token: string, bookId: string): Promise<void> {
  await request<void>(`/reading/books/${bookId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchBookQuotes(
  token: string,
  bookId: string
): Promise<BookQuote[]> {
  const data = await request<{ quotes: BookQuote[] }>(
    `/reading/books/${bookId}/quotes`,
    { token }
  );
  return data.quotes;
}

export async function createBookQuoteApi(
  token: string,
  input: CreateBookQuoteRequest
): Promise<BookQuote> {
  const data = await request<{ quote: BookQuote }>('/reading/quotes', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.quote;
}

export async function updateBookQuoteApi(
  token: string,
  quoteId: string,
  input: UpdateBookQuoteRequest
): Promise<BookQuote> {
  const data = await request<{ quote: BookQuote }>(`/reading/quotes/${quoteId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.quote;
}

export async function deleteBookQuoteApi(token: string, quoteId: string): Promise<void> {
  await request<void>(`/reading/quotes/${quoteId}`, {
    method: 'DELETE',
    token,
  });
}
