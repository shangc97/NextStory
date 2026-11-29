import { GENRES, type Book, type Genre } from '@/data/books';

/**
 * Initial recommendation weights.
 * These can be adjusted later based on testing.
 */
const WEIGHTS = {
  like: 3,
  save: 2,
  skip: -1,
  author: 2,
};

export type UserPreferences = {
  genres: Partial<Record<Genre, number>>;
  authors: Record<string, number>;
  interactionCount: number;
};

export type BookInteractions = {
  liked: Book[];
  saved: Book[];
  skipped: Book[];
};

/**
 * Normalize author names for consistent matching.
 */

const AUTHOR_ALIASES: Record<string, string> = {
  'john ronald reuel tolkien': 'jrr tolkien',
  'j r r tolkien': 'jrr tolkien',

  'joanne rowling': 'jk rowling',
  'j k rowling': 'jk rowling',

  'clive staples lewis': 'cs lewis',
  'c s lewis': 'cs lewis',

  'robert anson heinlein': 'robert heinlein',
  'robert a heinlein': 'robert heinlein',

  'ursula kroeber le guin': 'ursula k le guin',

  'james matthew barrie': 'jm barrie',
  'j m barrie': 'jm barrie',

  'alan alexander milne': 'aa milne',
  'a a milne': 'aa milne',
};

function normalizeAuthor(author: string): string {
  const normalized = author
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const canonical =
    AUTHOR_ALIASES[normalized] ?? normalized;

  return canonical.replace(
    /\b(?:[a-z] ){1,}[a-z]\b/g,
    (initials) => initials.replace(/\s/g, '')
  );
}


function getAuthors(book: Book): string[] {
  return [...new Set(
    book.author
      .split(',')
      .map(normalizeAuthor)
      .filter(
        (author) =>
          author.length > 0 &&
          author !== 'unknown author' &&
          author !== 'unknown'
      )
  )];
}

/**
 * Build a preference profile from the user's
 * liked, saved and skipped books.
 */
export function buildUserPreferences(
  interactions: BookInteractions
): UserPreferences {
  const genres: Partial<Record<Genre, number>> = {};
  const authors: Record<string, number> =
    Object.create(null);

  const interactedIds = new Set<string>();

  function applyInteraction(
    book: Book,
    weight: number
  ) {
    interactedIds.add(book.id);

    // Update genre preference.
    genres[book.genre] =
      (genres[book.genre] ?? 0) + weight;

    // Update author preferences.
    for (const author of getAuthors(book)) {
      authors[author] =
        (authors[author] ?? 0) + weight;
    }
  }

  interactions.liked.forEach((book) =>
    applyInteraction(book, WEIGHTS.like)
  );

  interactions.saved.forEach((book) =>
    applyInteraction(book, WEIGHTS.save)
  );

  interactions.skipped.forEach((book) =>
    applyInteraction(book, WEIGHTS.skip)
  );

  return {
    genres,
    authors,
    interactionCount: interactedIds.size,
  };
}

/**
 * Calculate how closely a book matches
 * the user's preferences.
 */
export function scoreBook(
  book: Book,
  preferences: UserPreferences
): number {
  const genreScore =
    preferences.genres[book.genre] ?? 0;

  const authorScores = getAuthors(book).map(
    (author) => preferences.authors[author] ?? 0
  );

  const authorScore =
    authorScores.length > 0
      ? Math.max(...authorScores)
      : 0;

  return genreScore + authorScore * WEIGHTS.author;
}

/**
 * Rank books from most relevant to least relevant.
 * Preserve the original order for new users
 * and books with equal recommendation scores.
 */
export function rankBooks(
  books: Book[],
  preferences: UserPreferences
): Book[] {
  if (preferences.interactionCount === 0) {
    return [...books];
  }

  return books
    .map((book, index) => ({
      book,
      index,
      score: scoreBook(book, preferences),
    }))
    .sort(
      (a, b) =>
        b.score - a.score || a.index - b.index
    )
    .map((item) => item.book);
}

/**
 * Return positively preferred genres,
 * ordered from strongest to weakest.
 */
export function getPreferredGenres(
  preferences: UserPreferences
): Genre[] {
  return Object.entries(preferences.genres)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([genre]) => genre as Genre);
}


/**
 * Select a genre for the next external book request.
 *
 * Manual filters always take priority.
 * Every fourth batch explores other genres.
 */
export function selectDiscoveryGenre(
  preferences: UserPreferences,
  batchNumber: number,
  selectedGenre: Genre | null = null
): Genre {
  // Respect the user's manual genre filter.
  if (selectedGenre) {
    return selectedGenre;
  }

  const preferredGenres = getPreferredGenres(preferences);

  // New users or users with no positive preferences.
  if (preferredGenres.length === 0) {
    return GENRES[batchNumber % GENRES.length];
  }

  // Explore other genres every fourth batch.
  if (batchNumber % 4 === 3) {
    const otherGenres = GENRES.filter(
      (genre) => !preferredGenres.includes(genre)
    );

    if (otherGenres.length > 0) {
      return otherGenres[
        Math.floor(batchNumber / 4) % otherGenres.length
      ];
    }
  }

  // Rotate through positively preferred genres.
  const personalizedIndex =
    batchNumber - Math.floor(batchNumber / 4);

  return preferredGenres[
    personalizedIndex % preferredGenres.length
  ];
}

