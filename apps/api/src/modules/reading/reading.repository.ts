import type {
  Book,
  BookQuote,
  BookStatus,
  UpdateBookQuoteRequest,
  UpdateBookRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface BookRow {
  id: string;
  user_id: string;
  title: string;
  author: string;
  total_pages: number;
  current_page: number;
  status: BookStatus;
  started_at: string;
  cover_url: string | null;
  created_at: Date;
  updated_at: Date;
}

interface BookQuoteRow {
  id: string;
  book_id: string;
  user_id: string;
  content: string;
  page_number: number | null;
  created_at: Date;
  updated_at: Date;
}

function toBook(row: BookRow): Book {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    author: row.author,
    total_pages: Number(row.total_pages),
    current_page: Number(row.current_page),
    status: row.status,
    started_at: row.started_at,
    cover_url: row.cover_url ?? null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toBookQuote(row: BookQuoteRow): BookQuote {
  return {
    id: row.id,
    book_id: row.book_id,
    user_id: row.user_id,
    content: row.content,
    page_number: row.page_number === null ? null : Number(row.page_number),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

const BOOK_COLUMNS = `
  id, user_id, title, author, total_pages, current_page, status,
  TO_CHAR(started_at, 'YYYY-MM-DD') AS started_at,
  cover_url,
  created_at, updated_at
`;

export async function findBooksByUser(userId: string): Promise<Book[]> {
  const result = await pool.query<BookRow>(
    `SELECT ${BOOK_COLUMNS}
     FROM books
     WHERE user_id = $1
     ORDER BY
       CASE status WHEN 'reading' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
       updated_at DESC`,
    [userId]
  );

  return result.rows.map(toBook);
}

export async function findBookByIdForUser(
  bookId: string,
  userId: string
): Promise<Book | null> {
  const result = await pool.query<BookRow>(
    `SELECT ${BOOK_COLUMNS}
     FROM books
     WHERE id = $1 AND user_id = $2`,
    [bookId, userId]
  );

  return result.rows[0] ? toBook(result.rows[0]) : null;
}

export async function createBookForUser(
  userId: string,
  input: {
    title: string;
    author: string;
    total_pages: number;
    current_page: number;
    status: BookStatus;
    started_at: string;
    cover_url: string | null;
  }
): Promise<Book> {
  const result = await pool.query<BookRow>(
    `INSERT INTO books (user_id, title, author, total_pages, current_page, status, started_at, cover_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8)
     RETURNING ${BOOK_COLUMNS}`,
    [
      userId,
      input.title,
      input.author,
      input.total_pages,
      input.current_page,
      input.status,
      input.started_at,
      input.cover_url,
    ]
  );

  return toBook(result.rows[0]);
}

export async function updateBookForUser(
  bookId: string,
  userId: string,
  input: UpdateBookRequest
): Promise<Book | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.title !== undefined) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if (input.author !== undefined) {
    values.push(input.author);
    sets.push(`author = $${values.length}`);
  }
  if (input.total_pages !== undefined) {
    values.push(input.total_pages);
    sets.push(`total_pages = $${values.length}`);
  }
  if (input.current_page !== undefined) {
    values.push(input.current_page);
    sets.push(`current_page = $${values.length}`);
  }
  if (input.status !== undefined) {
    values.push(input.status);
    sets.push(`status = $${values.length}`);
  }
  if (input.started_at !== undefined) {
    values.push(input.started_at);
    sets.push(`started_at = $${values.length}::date`);
  }
  if (input.cover_url !== undefined) {
    values.push(input.cover_url);
    sets.push(`cover_url = $${values.length}`);
  }

  if (sets.length === 0) {
    return findBookByIdForUser(bookId, userId);
  }

  sets.push('updated_at = NOW()');
  values.push(bookId, userId);

  const result = await pool.query<BookRow>(
    `UPDATE books
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING ${BOOK_COLUMNS}`,
    values
  );

  return result.rows[0] ? toBook(result.rows[0]) : null;
}

export async function deleteBookForUser(
  bookId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM books
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [bookId, userId]
  );

  return result.rowCount === 1;
}

export async function findQuotesByBookForUser(
  bookId: string,
  userId: string
): Promise<BookQuote[]> {
  const result = await pool.query<BookQuoteRow>(
    `SELECT id, book_id, user_id, content, page_number, created_at, updated_at
     FROM book_quotes
     WHERE book_id = $1 AND user_id = $2
     ORDER BY created_at DESC`,
    [bookId, userId]
  );

  return result.rows.map(toBookQuote);
}

export async function findQuotesByUser(userId: string): Promise<BookQuote[]> {
  const result = await pool.query<BookQuoteRow>(
    `SELECT id, book_id, user_id, content, page_number, created_at, updated_at
     FROM book_quotes
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );

  return result.rows.map(toBookQuote);
}

export async function createQuoteForUser(
  userId: string,
  input: { book_id: string; content: string; page_number: number | null }
): Promise<BookQuote> {
  const result = await pool.query<BookQuoteRow>(
    `INSERT INTO book_quotes (book_id, user_id, content, page_number)
     VALUES ($1, $2, $3, $4)
     RETURNING id, book_id, user_id, content, page_number, created_at, updated_at`,
    [input.book_id, userId, input.content, input.page_number]
  );

  return toBookQuote(result.rows[0]);
}

export async function updateQuoteForUser(
  quoteId: string,
  userId: string,
  input: UpdateBookQuoteRequest
): Promise<BookQuote | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.content !== undefined) {
    values.push(input.content);
    sets.push(`content = $${values.length}`);
  }
  if (input.page_number !== undefined) {
    values.push(input.page_number);
    sets.push(`page_number = $${values.length}`);
  }

  if (sets.length === 0) {
    const existing = await pool.query<BookQuoteRow>(
      `SELECT id, book_id, user_id, content, page_number, created_at, updated_at
       FROM book_quotes
       WHERE id = $1 AND user_id = $2`,
      [quoteId, userId]
    );
    return existing.rows[0] ? toBookQuote(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(quoteId, userId);

  const result = await pool.query<BookQuoteRow>(
    `UPDATE book_quotes
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, book_id, user_id, content, page_number, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toBookQuote(result.rows[0]) : null;
}

export async function deleteQuoteForUser(
  quoteId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM book_quotes
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [quoteId, userId]
  );

  return result.rowCount === 1;
}
