import { clientEnv } from '@/lib/client/env';
import { OpenAPIPage } from './openapi-page';
import { getServerApiReference } from './server-api-data';

export async function ServerApiReference() {
  const { props } = await getServerApiReference();
  const bundled = props.payload.bundled;
  if (!bundled) throw new Error('Missing server API document');
  return (
    <OpenAPIPage
      {...props}
      showDescription={false}
      payload={{
        ...props.payload,
        bundled: {
          ...bundled,
          servers: [
            {
              url: clientEnv.NEXT_PUBLIC_API_URL,
              description: 'Configured API server',
            },
          ],
        },
      }}
    />
  );
}
