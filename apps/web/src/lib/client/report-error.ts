import { clientEnv } from './env';

const reportedErrors = new WeakSet<Error>();

export async function reportFrontendError(error: Error & { digest?: string }) {
  if (reportedErrors.has(error)) return;
  reportedErrors.add(error);

  const apiUrl = clientEnv.NEXT_PUBLIC_API_URL;

  try {
    const response = await fetch(
      `${apiUrl.replace(/\/$/, '')}/api/v1/frontend-errors`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        keepalive: true,
        body: JSON.stringify({
          name: (error.name || 'Error').slice(0, 128),
          message: error.message.slice(0, 2048),
          stack: error.stack?.slice(0, 8192),
          digest: error.digest?.slice(0, 256),
        }),
      }
    );
    if (!response.ok) {
      console.error(
        `Frontend error reporting failed (HTTP ${response.status})`
      );
    }
  } catch (reportingError) {
    console.error('Frontend error reporting failed', reportingError);
  }
}
