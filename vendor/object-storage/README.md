# @md-oss/object-storage

Profile-based local object storage with a browser client and upload component.
The default avatar profile accepts JPEG, PNG and WebP up to 1 MiB, checks the
image format and pixel count, and stores a 256px WebP. Images are public by
default; writes require the authenticated owner.

## Server

```ts
import { createObjectStorageRouter } from '@md-oss/api';
import {
  createObjectStorage,
  extendAvatarStorageConfig,
} from '@md-oss/object-storage/server';

const storage = createObjectStorage({
  avatars: extendAvatarStorageConfig({
    maxSize: 2 * 1024 * 1024,
    resolvers: { directory: () => 'uploads/avatars' },
  }),
});

app.route('/api/v1/storage', createObjectStorageRouter({
  storage,
  baseUrl: 'https://api.example.com/api/v1/storage',
  allowedOrigin: 'https://web.example.com',
  getUserId: async (context) =>
    (await auth.api.getSession({ headers: context.req.raw.headers }))?.user.id ?? null,
}));
```

`baseUrl` must be a trusted, externally reachable URL, not a request Host
header. An unauthenticated GET at `/:profile` exposes only the profile's allowed
MIME types for upload controls. The controller accepts raw file POSTs at `/:profile` and returns
`{ url }`; GET and DELETE use `/:profile/:owner/:key`. DELETE and POST require
the configured Origin and session; DELETE is restricted to the owner. Private
profiles also restrict reads to the owner. Configure CORS to allow credentials,
`Content-Type`, and DELETE, and apply rate limiting to the mounted router.

Profiles define limits, MIME types, output `contentType`, a processing function,
and path resolvers. The processing function must validate file contents and
throw `ObjectStorageInputError` for invalid input. Optional `transformers`
apply on save and load. Treat profile configuration as trusted code.

The local provider stores files relative to the server's working directory
(the default is `uploads/avatars`). Use a persistent volume shared by all
server replicas; ephemeral containers will lose files. The directory and its
parents must be controlled exclusively by the server, not writable by
untrusted local users. Symlinked directories and final-file symlink reads are
rejected, but filesystem operations cannot protect against a hostile local
process racing directory changes. Configure backups, quotas, and lifecycle
cleanup: failed profile updates or abandoned uploads can leave orphaned files.
Public URLs are not secrets and must not be used for sensitive images.

## Browser

```tsx
import {
  createObjectStorageClient,
  ObjectStorageUpload,
} from '@md-oss/object-storage/client';

const avatars = createObjectStorageClient({
  baseUrl: 'https://api.example.com/api/v1/storage',
  profile: 'avatars',
});

<ObjectStorageUpload
  client={avatars}
  label="Upload avatar"
  onUploaded={(url) => saveUserImage(url)}
  onError={(error) => console.error(error)}
/>;
```

The upload control loads the active profile's MIME types and derives its file
input `accept` value from them. It remains disabled and displays an error if
the profile cannot be loaded. The file picker is only a hint: the server always
enforces the profile and validates the file contents.

`avatars.upload(file)` and `avatars.delete(url)` can also be plugged into
Better Auth UI's avatar options. Delete ignores legacy data URLs and external
images; matching storage URLs are authorized again on the server. Uploads get
distinct URLs so a replacement does not overwrite the current image before
the user profile update succeeds. Callers should delete old files after a
successful profile update and handle update failures and orphan cleanup.

## Development

```bash
pnpm --filter @md-oss/object-storage typecheck
pnpm --filter @md-oss/api exec tsx --test tests/object-storage.test.ts
```
