import type {
  Book,
  BookQuote,
  CreateBookQuoteRequest,
  CreateBookRequest,
  UpdateBookQuoteRequest,
  UpdateBookRequest,
} from '@core-planner/shared-types';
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
