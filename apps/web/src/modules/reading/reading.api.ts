import type {
  Book,
  BookCoverSearchResult,
  BookQuote,
  CreateBookQuoteRequest,
  CreateBookRequest,
  UpdateBookQuoteRequest,
  UpdateBookRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function searchBookCoversApi(
  token: string,
  query: string
): Promise<BookCoverSearchResult[]> {
  const data = await apiRequest<{ results: BookCoverSearchResult[] }>(
    `/reading/cover-search?q=${encodeURIComponent(query.trim())}`,
    { token }
  );
  return data.results;
}

export async function fetchBooks(token: string): Promise<Book[]> {
  const data = await apiRequest<{ books: Book[] }>('/reading/books', { token });
  return data.books;
}

export async function createBookApi(
  token: string,
  input: CreateBookRequest
): Promise<Book> {
  const data = await apiRequest<{ book: Book }>('/reading/books', {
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
  const data = await apiRequest<{ book: Book }>(`/reading/books/${bookId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.book;
}

export async function deleteBookApi(token: string, bookId: string): Promise<void> {
  await apiRequest<void>(`/reading/books/${bookId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchBookQuotes(
  token: string,
  bookId: string
): Promise<BookQuote[]> {
  const data = await apiRequest<{ quotes: BookQuote[] }>(
    `/reading/books/${bookId}/quotes`,
    { token }
  );
  return data.quotes;
}

export async function createBookQuoteApi(
  token: string,
  input: CreateBookQuoteRequest
): Promise<BookQuote> {
  const data = await apiRequest<{ quote: BookQuote }>('/reading/quotes', {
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
  const data = await apiRequest<{ quote: BookQuote }>(`/reading/quotes/${quoteId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.quote;
}

export async function deleteBookQuoteApi(token: string, quoteId: string): Promise<void> {
  await apiRequest<void>(`/reading/quotes/${quoteId}`, {
    method: 'DELETE',
    token,
  });
}
