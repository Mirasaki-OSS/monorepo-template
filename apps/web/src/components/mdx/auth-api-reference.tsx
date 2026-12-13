'use client';

import type { PageLayoutProps } from 'fumadocs-openapi';
import { createOpenAPIPage } from 'fumadocs-openapi/ui';
import {
  DocsPage,
  type DocsPageProps,
} from 'fumadocs-ui/layouts/notebook/page';
import { createContext, use, useEffect, useState } from 'react';
import { clientEnv } from '@/lib/client/env';
import { getAuthOperationId, parseAuthApiReference } from './auth-api-data';

type AuthApiReference = ReturnType<typeof parseAuthApiReference>;
type ReferenceState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; reference: AuthApiReference };

const ReferenceContext = createContext<ReferenceState>({ status: 'loading' });

function AuthApiLayout({ operations }: PageLayoutProps) {
  return (
    <div className="flex flex-col gap-24 text-sm @container">
      {operations?.map(({ item, children }) => (
        <section key={`${item.method}:${item.path}`}>
          <h2 id={getAuthOperationId(item)}>
            {item.method.toUpperCase()} {item.path}
          </h2>
          {children}
        </section>
      ))}
    </div>
  );
}

const AuthOpenAPIPage = createOpenAPIPage({
  components: { Layout: AuthApiLayout },
  playground: { enabled: false },
});

export function AuthDocsPage({ toc = [], children, ...props }: DocsPageProps) {
  const [state, setState] = useState<ReferenceState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const baseUrl = clientEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
        const url = `${baseUrl}/api/auth/open-api/generate-schema`;
        const response = await fetch(url, {
          cache: 'no-store',
          credentials: 'omit',
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const reference = parseAuthApiReference(await response.json());
        setState({ status: 'ready', reference });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return (
    <ReferenceContext value={state}>
      <DocsPage
        {...props}
        toc={state.status === 'ready' ? [...state.reference.toc, ...toc] : toc}
      >
        {children}
      </DocsPage>
    </ReferenceContext>
  );
}

export function AuthApiReference() {
  const state = use(ReferenceContext);
  if (state.status === 'loading') {
    return <p role="status">Loading authentication API reference...</p>;
  }
  if (state.status === 'error') {
    return (
      <p role="alert">
        Failed to load authentication API reference: {state.message}
      </p>
    );
  }
  return (
    <AuthOpenAPIPage
      document="auth-api"
      operations={state.reference.operations}
      payload={{ bundled: state.reference.document }}
      showDescription
    />
  );
}
