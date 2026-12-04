'use client';

import { useEffect } from 'react';
import { reportFrontendError } from '@/lib/client/report-error';

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    void reportFrontendError(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <title>Error</title>
        <h2>Something went wrong</h2>
        <button type="button" onClick={() => unstable_retry()}>
          Try again
        </button>
      </body>
    </html>
  );
}
