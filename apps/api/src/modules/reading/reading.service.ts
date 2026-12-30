import type {
  Book,
  BookCoverSearchResult,
  BookQuote,
  CreateBookQuoteRequest,
  CreateBookRequest,
  UpdateBookQuoteRequest,
  UpdateBookRequest,
} from '@core-planner/shared-types';
import { env } from '../../config/env.js';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createBookForUser,
  createQuoteForUser,
  deleteBookForUser,
  deleteQuoteForUser,
  findBookByIdForUser,
  findBooksByUser,
  findQuotesByBookForUser,
  updateBookForUser,
  updateQuoteForUser,
} from './reading.repository.js';

export class ReadingError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'ReadingError';
  }
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const COVER_CACHE_TTL_MS = 15 * 60 * 1000;
const coverSearchCache = new Map<
  string,
  { results: BookCoverSearchResult[]; fetchedAt: number }
>();

function normalizeGoogleCoverUrl(raw: string): string {
  return raw
    .replace(/^http:\/\//i, 'https://')
    .replace(/&edge=curl/gi, '')
    .trim();
}

export async function searchBookCovers(query: string): Promise<BookCoverSearchResult[]> {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return [];

  const cached = coverSearchCache.get(normalized);
  if (cached && Date.now() - cached.fetchedAt < COVER_CACHE_TTL_MS) {
    return cached.results;
  }

  if (env.NODE_ENV === 'test') {
    return [];
  }

  const results: BookCoverSearchResult[] = [];
  const seenUrls = new Set<string>();

  const pushUnique = (item: BookCoverSearchResult) => {
    if (seenUrls.has(item.cover_url) || results.length >= 6) return;
    seenUrls.add(item.cover_url);
    results.push(item);
  };

  // 1) Google Books API (gratuita sem chave para volume moderado)
  try {
    const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query.trim())}&maxResults=6&printType=books`;
    const res = await fetch(gbUrl, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = (await res.json()) as {
        items?: Array<{
          volumeInfo?: {
            title?: string;
            authors?: string[];
            pageCount?: number;
            imageLinks?: { thumbnail?: string; smallThumbnail?: string };
          };
        }>;
      };
      for (const item of data.items ?? []) {
        const info = item.volumeInfo;
        const rawCover =
          info?.imageLinks?.thumbnail || info?.imageLinks?.smallThumbnail || '';
        if (!info?.title || !rawCover) continue;
        const coverUrl = normalizeGoogleCoverUrl(rawCover);
        if (!coverUrl.startsWith('https://')) continue;
        pushUnique({
          title: info.title.slice(0, 160),
          author: (info.authors?.filter(Boolean).join(', ') || '').slice(0, 120),
          total_pages:
            typeof info.pageCount === 'number' && info.pageCount > 0
              ? Math.trunc(info.pageCount)
              : null,
          cover_url: coverUrl,
          source: 'google_books',
        });
      }
    }
  } catch {
    // Fallback para Open Library abaixo
  }

  // 2) Fallback: Open Library Search API
  if (results.length < 3) {
    try {
      const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(query.trim())}&limit=6&fields=title,author_name,number_of_pages_median,cover_i`;
      const res = await fetch(olUrl, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as {
          docs?: Array<{
            title?: string;
            author_name?: string[];
            number_of_pages_median?: number;
            cover_i?: number;
          }>;
        };
        for (const doc of data.docs ?? []) {
          if (!doc.title || typeof doc.cover_i !== 'number') continue;
          const coverUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`;
          pushUnique({
            title: doc.title.slice(0, 160),
            author: (doc.author_name?.filter(Boolean).join(', ') || '').slice(0, 120),
            total_pages:
              typeof doc.number_of_pages_median === 'number' &&
              doc.number_of_pages_median > 0
                ? Math.trunc(doc.number_of_pages_median)
                : null,
            cover_url: coverUrl,
            source: 'open_library',
          });
        }
      }
    } catch {
      // Sem resultados externos disponíveis agora
    }
  }

  if (coverSearchCache.size >= 100) {
    const oldestKey = coverSearchCache.keys().next().value;
    if (oldestKey) coverSearchCache.delete(oldestKey);
  }
  coverSearchCache.set(normalized, { results, fetchedAt: Date.now() });
  return results;
}

export async function listBooks(userId: string): Promise<Book[]> {
  return findBooksByUser(userId);
}

export async function createBook(
  userId: string,
  input: CreateBookRequest
): Promise<Book> {
  const currentPage = input.current_page ?? 0;
  if (currentPage > input.total_pages) {
    throw new ReadingError(400, 'current_page cannot exceed total_pages.');
  }

  const startedAt = input.started_at ?? getTodayDateString();
  if (!isValidCalendarDate(startedAt)) {
    throw new ReadingError(400, 'Invalid started_at date. Expected YYYY-MM-DD.');
  }

  const status =
    input.status ?? (currentPage === input.total_pages ? 'completed' : 'reading');

  return createBookForUser(userId, {
    title: input.title.trim(),
    author: input.author.trim(),
    total_pages: input.total_pages,
    current_page: currentPage,
    status,
    started_at: startedAt,
    cover_url: input.cover_url ?? null,
  });
}

export async function updateBook(
  bookId: string,
  userId: string,
  input: UpdateBookRequest
): Promise<Book> {
  const existing = await findBookByIdForUser(bookId, userId);
  if (!existing) {
    throw new ReadingError(404, 'Book not found.');
  }

  const effectiveTotalPages = input.total_pages ?? existing.total_pages;
  const effectiveCurrentPage = input.current_page ?? existing.current_page;

  if (effectiveCurrentPage > effectiveTotalPages) {
    throw new ReadingError(400, 'current_page cannot exceed total_pages.');
  }

  if (input.started_at !== undefined && !isValidCalendarDate(input.started_at)) {
    throw new ReadingError(400, 'Invalid started_at date. Expected YYYY-MM-DD.');
  }

  const normalized: UpdateBookRequest = {};
  if (input.title !== undefined) {
    normalized.title = input.title.trim();
  }
  if (input.author !== undefined) {
    normalized.author = input.author.trim();
  }
  if (input.total_pages !== undefined) {
    normalized.total_pages = input.total_pages;
  }
  if (input.current_page !== undefined) {
    normalized.current_page = input.current_page;
  }
  if (input.started_at !== undefined) {
    normalized.started_at = input.started_at;
  }
  if (input.cover_url !== undefined) {
    normalized.cover_url = input.cover_url;
  }
  if (input.status !== undefined) {
    normalized.status = input.status;
  } else if (
    input.current_page !== undefined &&
    effectiveCurrentPage === effectiveTotalPages
  ) {
    normalized.status = 'completed';
  }

  const updated = await updateBookForUser(bookId, userId, normalized);
  if (!updated) {
    throw new ReadingError(404, 'Book not found.');
  }

  return updated;
}

export async function deleteBook(bookId: string, userId: string): Promise<void> {
  const deleted = await deleteBookForUser(bookId, userId);
  if (!deleted) {
    throw new ReadingError(404, 'Book not found.');
  }
}

export async function listBookQuotes(
  bookId: string,
  userId: string
): Promise<BookQuote[]> {
  const book = await findBookByIdForUser(bookId, userId);
  if (!book) {
    throw new ReadingError(404, 'Book not found.');
  }

  return findQuotesByBookForUser(bookId, userId);
}

export async function createBookQuote(
  userId: string,
  input: CreateBookQuoteRequest
): Promise<BookQuote> {
  const book = await findBookByIdForUser(input.book_id, userId);
  if (!book) {
    throw new ReadingError(404, 'Book not found.');
  }

  if (
    input.page_number !== undefined &&
    input.page_number !== null &&
    input.page_number > book.total_pages
  ) {
    throw new ReadingError(400, 'page_number cannot exceed total_pages of the book.');
  }

  return createQuoteForUser(userId, {
    book_id: input.book_id,
    content: input.content.trim(),
    page_number: input.page_number ?? null,
  });
}

export async function updateBookQuote(
  quoteId: string,
  userId: string,
  input: UpdateBookQuoteRequest
): Promise<BookQuote> {
  const normalized: UpdateBookQuoteRequest = {};
  if (input.content !== undefined) {
    normalized.content = input.content.trim();
  }
  if (input.page_number !== undefined) {
    normalized.page_number = input.page_number;
  }

  const updated = await updateQuoteForUser(quoteId, userId, normalized);
  if (!updated) {
    throw new ReadingError(404, 'Quote not found.');
  }

  return updated;
}

export async function deleteBookQuote(quoteId: string, userId: string): Promise<void> {
  const deleted = await deleteQuoteForUser(quoteId, userId);
  if (!deleted) {
    throw new ReadingError(404, 'Quote not found.');
  }
}
