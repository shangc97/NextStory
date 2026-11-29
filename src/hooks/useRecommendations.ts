
import { useEffect, useMemo, useRef } from 'react';

import { type Book } from '@/data/books';

import {
  buildUserPreferences,
  getPreferredGenres,
  rankBooks,
} from '@/services/recommendations';

import { useCatalogue } from '@/store/catalogue';
import { useLibrary } from '@/store/library';

export function useRecommendations() {
  const { liked, saved, skipped, hydrated } = useLibrary();

  const {
    getBookById,
    loadExternalBook,
  } = useCatalogue();

  // Prevent repeated requests for the same book.
  const requestedIds = useRef(new Set<string>());

  // Collect all unique interacted book IDs.
  const interactedIds = useMemo(
    () => [...new Set([...liked, ...saved, ...skipped])],
    [liked, saved, skipped]
  );

  /**
   * Load missing external book metadata.
   *
   * This is particularly important after restarting
   * the app because the external cache is in memory.
   */
  useEffect(() => {
    if (!hydrated) return;

    let cancelled = false;

    const missingIds = interactedIds.filter(
      (id) =>
        !getBookById(id) &&
        !requestedIds.current.has(id) &&
        (
          id.startsWith('google:') ||
          id.startsWith('openlibrary:')
        )
    );

    async function loadMissingBooks() {
      // Fetch in small batches to avoid sending
      // too many API requests at the same time.
      const batchSize = 3;

      for (
        let index = 0;
        index < missingIds.length;
        index += batchSize
      ) {
        if (cancelled) return;

        const batch = missingIds.slice(
          index,
          index + batchSize
        );

        await Promise.allSettled(
          batch.map(async (id) => {
            if (requestedIds.current.has(id)) return;

            requestedIds.current.add(id);

            try {
              await loadExternalBook(id);
            } catch (error) {
              console.warn(
                '[Recommendations] Unable to load book:',
                id
              );
            }
          })
        );
      }
    }

    void loadMissingBooks();

    return () => {
      cancelled = true;
    };
  }, [
    hydrated,
    interactedIds,
    getBookById,
    loadExternalBook,
  ]);

  /**
   * Build preferences using available book metadata.
   */
  const preferences = useMemo(() => {
    function resolveBooks(ids: string[]): Book[] {
      return ids
        .map((id) => getBookById(id))
        .filter(
          (book): book is Book => book !== undefined
        );
    }

    return buildUserPreferences({
      liked: resolveBooks(liked),
      saved: resolveBooks(saved),
      skipped: resolveBooks(skipped),
    });
  }, [
    liked,
    saved,
    skipped,
    getBookById,
  ]);

  /**
   * Determine the user's preferred genres.
   */
  const preferredGenres = useMemo(
    () => getPreferredGenres(preferences),
    [preferences]
  );

  /**
   * Rank any collection of books using
   * the current user's preferences.
   */
  function recommendBooks(books: Book[]): Book[] {
    return rankBooks(books, preferences);
  }

  return {
    preferences,
    preferredGenres,
    recommendBooks,
    hasPreferences: preferences.interactionCount > 0,
  };
}
