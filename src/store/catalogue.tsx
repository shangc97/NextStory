import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  type Book,
  type Genre,
  GENRES,
  getAllBooks,
} from '@/data/books';

import {
  getOpenLibraryWork,
  searchOpenLibrary,
} from '@/services/openLibrary';

import {
  openLibrarySearchToBook,
  openLibraryWorkToBook,
} from '@/services/openLibraryAdapter';

import { googleBookToBook } from '@/services/bookAdapter';
import {
  getGoogleBookById,
  searchGoogleBooks,
} from '@/services/googleBooks';
import { db, firestoreBooksEnabled } from '@/services/firebase';
import { useAuth } from '@/store/auth';

export type ExternalPagination = {
  provider: 'google' | 'openlibrary';
  googleIndex: number;
  openLibraryIndex: number;
};

export type ExternalBooksPage = {
  books: Book[];
  hasMore: boolean;
  nextPagination: ExternalPagination;
};

export function createExternalPagination(): ExternalPagination {
  return {
    provider: 'google',
    googleIndex: 0,
    openLibraryIndex: 0,
  };
}

type CatalogueValue = {
  books: Book[];
  getBookById: (id: string) => Book | undefined;
  searchBooks: (text: string, genre?: Genre | null) => Book[];
  searchExternalBooks: (
    text: string,
    pagination?: ExternalPagination,
    genre?: Genre | null
  ) => Promise<ExternalBooksPage>;
  loadExternalBook: (id: string) => Promise<Book | undefined>;
};

const CatalogueContext = createContext<CatalogueValue | null>(null);

function isBook(value: Record<string, unknown>): boolean {
  return ['title', 'author', 'hook', 'description'].every(
    (key) => typeof value[key] === 'string'
  ) &&
    GENRES.includes(value.genre as Genre) &&
    typeof value.rating === 'number' &&
    Number.isFinite(value.rating) &&
    typeof value.year === 'number' &&
    Number.isInteger(value.year) &&
    (value.coverId === undefined ||
      (typeof value.coverId === 'number' &&
        Number.isInteger(value.coverId)));
}


function mergeBookMetadata(
  preferred: Book,
  fallback: Book
): Book {
  const missingDescription =
    'No description is available for this book.';

  return {
    ...fallback,
    ...preferred,

    title:
      preferred.title !== 'Untitled'
        ? preferred.title
        : fallback.title,

    author:
      preferred.author !== 'Unknown author'
        ? preferred.author
        : fallback.author,

    genre:
      preferred.genre === 'Fiction' &&
      fallback.genre !== 'Fiction'
        ? fallback.genre
        : preferred.genre,

    description:
      preferred.description &&
      preferred.description !== missingDescription
        ? preferred.description
        : fallback.description,

    hook:
      preferred.description &&
      preferred.description !== missingDescription
        ? preferred.hook
        : fallback.hook,

    rating: preferred.rating || fallback.rating,

    year: preferred.year || fallback.year,

    coverId:
      preferred.coverId ?? fallback.coverId,

    coverImageUrl:
      preferred.coverImageUrl ??
      fallback.coverImageUrl,
  };
}


export function CatalogueProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const uid = user?.uid;

  const [books, setBooks] = useState<Book[]>([]);
  const [externalBooks, setExternalBooks] = useState<
    Record<string, Book>
  >({});
  const externalCacheRef = useRef<Record<string, Book>>({});

  const detailedBookIdsRef = useRef(new Set<string>());

  const pendingBookRequestsRef = useRef(
    new Map<string, Promise<Book | undefined>>()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!uid || !db || !firestoreBooksEnabled) {
      setBooks([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    return onSnapshot(
      query(collection(db, 'book'), orderBy('order')),
      (snapshot) => {
        const values = snapshot.docs.map((item) => ({
          ...item.data(),
          id: item.id,
        }));

        if (!values.every(isBook)) {
          setError(
            'Some books could not be loaded. Please contact the project maintainer.'
          );
        } else {
          setBooks(values as Book[]);
          setError(null);
        }

        setLoading(false);
      },
      () => {
        setLoading(false);
        setError(
          'Unable to load books. Check your connection and try again.'
        );
      }
    );
  }, [uid, attempt]);

  const localBooks = firestoreBooksEnabled
    ? books
    : getAllBooks();


const rememberBooks = useCallback(
  (items: Book[], detailed = false): Book[] => {
    const next = { ...externalCacheRef.current };

    let changed = false;

    const resolved = items.map((book) => {
      const existing = next[book.id];

      const hasDetailedMetadata =
        detailedBookIdsRef.current.has(book.id);

      let merged = book;

      if (existing) {
        merged = detailed || !hasDetailedMetadata
          ? mergeBookMetadata(book, existing)
          : mergeBookMetadata(existing, book);
      }

      if (detailed) {
        detailedBookIdsRef.current.add(book.id);
      }

      if (
        !existing ||
        JSON.stringify(existing) !== JSON.stringify(merged)
      ) {
        next[book.id] = merged;
        changed = true;
      }

      return next[book.id];
    });

    if (changed) {
      externalCacheRef.current = next;
      setExternalBooks(next);
    }

    return resolved;
  },
  []
);


  const getBookById = useCallback(
    (id: string) =>
      localBooks.find((book) => book.id === id) ??
      externalBooks[id],
    [localBooks, externalBooks]
  );

  const searchBooks = useCallback(
    (text: string, genre?: Genre | null) => {
      const term = text.trim().toLowerCase();

      return localBooks.filter(
        (book) =>
          (!genre || book.genre === genre) &&
          (!term ||
            book.title.toLowerCase().includes(term) ||
            book.author.toLowerCase().includes(term))
      );
    },
    [localBooks]
  );



const searchExternalBooks = useCallback(
  async (
    text: string,
    pagination: ExternalPagination = createExternalPagination(),
    genre?: Genre | null
  ): Promise<ExternalBooksPage> => {
    const term = text.trim();

    if (!term && !genre) {
      return {
        books: [],
        hasMore: false,
        nextPagination: pagination,
      };
    }

    const searchTerm = [
      term,
      genre ? `subject:${genre}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const pageSize = 20;

    // Try Google Books while it is the active provider.
    if (pagination.provider === 'google') {
      try {
        const startIndex = pagination.googleIndex;

        const response = await searchGoogleBooks(
          searchTerm,
          startIndex,
          pageSize
        );

        const converted = response.books.map(
          googleBookToBook
        );

        const resolved = rememberBooks(converted);

        return {
          books: resolved,

          hasMore:
            response.books.length > 0 &&
            startIndex + pageSize < response.totalItems,

          nextPagination: {
            ...pagination,
            provider: 'google',
            googleIndex: startIndex + pageSize,
          },
        };
      } catch {
        console.warn(
          '[NextStory] Google Books unavailable. Using Open Library.'
        );
      }
    }

    // Open Library uses its own independent offset.
    const startIndex = pagination.openLibraryIndex;

    const response = await searchOpenLibrary(
      searchTerm,
      startIndex,
      pageSize
    );

    const converted = response.books.map(
      openLibrarySearchToBook
    );

    const resolved = rememberBooks(converted);

    return {
      books: resolved,

      hasMore:
        response.books.length > 0 &&
        startIndex + pageSize < response.totalItems,

      nextPagination: {
        ...pagination,
        provider: 'openlibrary',
        openLibraryIndex: startIndex + pageSize,
      },
    };
  },
  [rememberBooks]
);





const loadExternalBook = useCallback(
  async (id: string): Promise<Book | undefined> => {
    const cached = externalCacheRef.current[id];

    // Avoid fetching detailed metadata again.
    if (cached && detailedBookIdsRef.current.has(id)) {
      return cached;
    }

    // Reuse an existing request for the same book.
    const pending = pendingBookRequestsRef.current.get(id);

    if (pending) {
      return pending;
    }

    const request = (async (): Promise<Book | undefined> => {
      if (id.startsWith('google:')) {
        const volumeId = id.slice('google:'.length);

        const result = await getGoogleBookById(volumeId);

        const book = googleBookToBook(result);

        return rememberBooks([book], true)[0];
      }

      if (id.startsWith('openlibrary:')) {
        const workKey = id.slice('openlibrary:'.length);

        const workId = workKey.replace(/^\/?works\//, '');

        const result = await getOpenLibraryWork(workId);

        const book = openLibraryWorkToBook(
          result,
          externalCacheRef.current[id]
        );

        return rememberBooks([book], true)[0];
      }

      return undefined;
    })();

    pendingBookRequestsRef.current.set(id, request);

    try {
      return await request;
    } finally {
      pendingBookRequestsRef.current.delete(id);
    }
  },
  [rememberBooks]
);



  const value = useMemo<CatalogueValue>(
    () => ({
      books: localBooks,
      getBookById,
      searchBooks,
      searchExternalBooks,
      loadExternalBook,
    }),
    [
      localBooks,
      getBookById,
      searchBooks,
      searchExternalBooks,
      loadExternalBook,
    ]
  );

  const showStatus =
    firestoreBooksEnabled && !!uid && (loading || !!error);

  return (
    <CatalogueContext.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}

        {showStatus ? (
          <View
            style={[StyleSheet.absoluteFill, styles.status]}
            accessibilityViewIsModal
          >
            {loading ? <ActivityIndicator /> : null}

            <Text accessibilityRole={error ? 'alert' : undefined}>
              {error ?? 'Loading books…'}
            </Text>

            {error ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setLoading(true);
                  setError(null);
                  setAttempt((value) => value + 1);
                }}
                style={{ padding: 16 }}
              >
                <Text>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </CatalogueContext.Provider>
  );
}

export function useCatalogue() {
  const context = useContext(CatalogueContext);

  if (!context) {
    throw new Error(
      'useCatalogue must be used inside CatalogueProvider'
    );
  }

  return context;
}

const styles = StyleSheet.create({
  status: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
    backgroundColor: '#FAFAFA',
  },
});
