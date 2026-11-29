
import { type Book } from '@/data/books';
import { type GoogleBook } from '@/services/googleBooks';
import { classifyGenre } from '@/services/genreClassifier';

function cleanDescription(description?: string): string {
  if (!description) {
    return 'No description is available for this book.';
  }

  return description
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function googleBookToBook(item: GoogleBook): Book {
  const info = item.volumeInfo ?? {};
  const description = cleanDescription(info.description);

  const year = Number.parseInt(
    info.publishedDate?.slice(0, 4) ?? '',
    10
  );

  const rating = info.averageRating;

  const coverImageUrl =
    info.imageLinks?.thumbnail ??
    info.imageLinks?.smallThumbnail;

  return {
    id: `google:${item.id}`,
    title: info.title?.trim() || 'Untitled',
    author: info.authors?.join(', ') || 'Unknown author',

    genre: classifyGenre(info.categories),

    rating:
      typeof rating === 'number' &&
      Number.isFinite(rating) &&
      rating >= 0 &&
      rating <= 5
        ? rating
        : 0,

    year: Number.isFinite(year) ? year : 0,
    hook: description.slice(0, 150),
    description,
    coverImageUrl: coverImageUrl?.replace(
      /^http:/,
      'https:'
    ),
    source: 'google',
  };
}
