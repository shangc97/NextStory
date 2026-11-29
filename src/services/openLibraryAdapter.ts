
import { type Book } from '@/data/books';

import {
  type OpenLibrarySearchBook,
  type OpenLibraryWork,
} from '@/services/openLibrary';

import { classifyGenre } from '@/services/genreClassifier';

function getDescription(
  value?: string | { type?: string; value?: string }
): string {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }

  if (typeof value === 'object' && value?.value?.trim()) {
    return value.value.trim();
  }

  return 'No description is available for this book.';
}

export function openLibrarySearchToBook(
  item: OpenLibrarySearchBook
): Book {
  const description =
    typeof item.first_sentence === 'string'
      ? item.first_sentence
      : Array.isArray(item.first_sentence)
        ? item.first_sentence.join(' ')
        : 'No description is available for this book.';

  const rating = item.ratings_average;

  return {
    id: `openlibrary:${item.key.split('/').pop()}`,
    title: item.title?.trim() || 'Untitled',
    author: item.author_name?.join(', ') || 'Unknown author',

    genre: classifyGenre(item.subject),

    rating:
      typeof rating === 'number' &&
      Number.isFinite(rating) &&
      rating >= 0 &&
      rating <= 5
        ? rating
        : 0,

    year: item.first_publish_year ?? 0,
    hook: description.slice(0, 150),
    description,
    coverId: item.cover_i,
    source: 'openlibrary',
  };
}

export function openLibraryWorkToBook(
  item: OpenLibraryWork,
  previous?: Book
): Book {
  const description = getDescription(item.description);

  const year = Number.parseInt(
    item.first_publish_date?.slice(0, 4) ?? '',
    10
  );

  return {
    id: `openlibrary:${item.key.split('/').pop()}`,
    title: item.title?.trim() || previous?.title || 'Untitled',
    author: item.authorNames?.join(', ') || previous?.author || 'Unknown author',

    genre: classifyGenre(
      item.subjects,
      previous?.genre ?? 'Fiction'
    ),

    rating: previous?.rating ?? 0,

    year: Number.isFinite(year)
      ? year
      : previous?.year ?? 0,

    hook:
      description === 'No description is available for this book.'
        ? previous?.hook ?? description
        : description.slice(0, 150),

    description:
      description === 'No description is available for this book.'
        ? previous?.description ?? description
        : description,

    coverId: item.covers?.[0] ?? previous?.coverId,
    source: 'openlibrary',
  };
}
