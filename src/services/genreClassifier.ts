
import { type Genre } from '@/data/books';

const GENRE_RULES: {
  genre: Genre;
  keywords: string[];
}[] = [
  {
    genre: 'Sci-fi',
    keywords: [
      'science fiction',
      'sci-fi',
      'sci fi',
      'scifi',
    ],
  },
  {
    genre: 'Fantasy',
    keywords: [
      'fantasy',
      'fantasies',
      'magic',
      'mythology',
    ],
  },
  {
    genre: 'Mystery',
    keywords: [
      'mystery',
      'mysteries',
      'thriller',
      'detective',
      'crime fiction',
      'suspense',
    ],
  },
  {
    genre: 'Romance',
    keywords: [
      'romance',
      'romantic fiction',
      'love stories',
    ],
  },
  {
    genre: 'Biography',
    keywords: [
      'biography',
      'biographies',
      'autobiography',
      'autobiographies',
      'memoir',
    ],
  },
  {
    genre: 'Self-help',
    keywords: [
      'self-help',
      'self help',
      'self-improvement',
      'personal development',
      'personal growth',
    ],
  },
  {
    genre: 'History',
    keywords: [
      'history',
      'historical studies',
      'historical events',
    ],
  },
];

export function classifyGenre(
  categories: string[] = [],
  fallback: Genre = 'Fiction'
): Genre {
  const values = categories.map((category) =>
    category.trim().toLowerCase()
  );

  for (const { genre, keywords } of GENRE_RULES) {
    const matches = keywords.some((keyword) =>
      values.some((category) =>
        category.includes(keyword)
      )
    );

    if (matches) {
      return genre;
    }
  }

  return fallback;
}
