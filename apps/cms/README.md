# @md-oss/cms

An optional [Payload](https://payloadcms.com/) content management application.

The CMS is a separate Next.js application. Its Payload user accounts are
independent of the application's Better Auth accounts. Selecting `apps/cms`
when preparing the template also preserves the web app and its `/blog` pages.

## Local setup

Use Node.js `^22.23.5`, `^24.22.3`, or `>=26.13.1`. Create a separate PostgreSQL
database for the CMS, set `CMS_DATABASE_URL`, and set `PAYLOAD_SECRET` to a
unique random value of at least 32 characters. Set `CMS_API_URL` to the CMS
origin reachable by the web server and `CMS_PUBLIC_URL` to the origin reachable
by visitors; both default to `http://localhost:3001` in `.env.example`.
The variables must be present in the environment when starting the apps.

```bash
pnpm --filter @md-oss/cms db:migrate
pnpm --filter @md-oss/cms dev
```

Visit `http://localhost:3001/admin` and create the first user immediately.
**Protect the admin and API endpoints from untrusted access until the first
account is registered**: Payload's first-user registration is available to
anyone who can reach the uninitialized CMS. Use a private network or access
proxy, not an exposed public instance. The first user is a `cms-admin`; users
created by an admin default to `cms-editor`.
Editors can manage and publish posts and media; admins can also manage CMS
users and roles. Extend the permission map in `src/access.ts` as needed.

## Dynamic Content

Create a profile under Authors for each CMS user who writes posts. Profiles
contain a public display name, slug, avatar, biography, website, and social
links. They are separate from private login accounts: account email, role, and
credentials are never exposed in public profiles. Editors can create and edit
their own profile; admins can manage all profiles. Removing a CMS user retains
their public author profile and bylines for existing posts.

Create posts under Posts, assign one or more authors, and optionally add
categories, tags, a cover, and SEO overrides. Editors can upload images into
rich text. Save drafts and publish when ready; anonymous readers only receive
published posts. The first publication sets the publication date, which editors
can adjust. Existing posts remain unassigned during migration and retain their
creation date as their publication date.

The web app fetches content at request time, so the CMS must be running to view
`/blog`. The blog includes search over titles and excerpts, category and tag
filters, author pages, reading time, related posts sharing a tag, social
metadata, and an RSS feed at `/blog/feed.xml`. Internal document relationships
in rich text are disabled; use URL links instead.

## Media and migrations

`CMS_MEDIA_DIR` controls local storage (default: `media`, relative to the CMS
working directory). Uploads are public, including images used by draft posts:
do not upload confidential files. Persist and back up this directory alongside
the database. Local filesystem storage is intended for a single CMS instance;
multiple instances need shared storage or a Payload storage adapter.

After changing collections, create and review a migration with
`pnpm --filter @md-oss/cms db:generate`, commit the generated files, and run
`pnpm --filter @md-oss/cms db:migrate` before starting the new version.
Schema push is disabled.

The HTTP integration test runs only when `CMS_TEST_URL` is set. Point it at a
disposable, migrated CMS with an existing admin and provide
`CMS_TEST_ADMIN_EMAIL` and `CMS_TEST_ADMIN_PASSWORD`; optionally set
`CMS_TEST_WEB_URL` to also test the blog. The test creates and deletes content.

## Docker Compose

Create the separate CMS database on the configured PostgreSQL server first.
Put the CMS variables in the Compose environment file. For isolated Compose,
`CMS_DATABASE_URL` must use `postgres` as its hostname, and `CMS_API_URL` must
be `http://cms:3001` for the web container; `CMS_PUBLIC_URL` must remain a
browser-reachable URL. Configure a reverse proxy and HTTPS for production.
The optional `cms` profile migrates the database before starting CMS and
persists uploads in the `cms_media` volume:

```bash
ENV=production PROFILE=cms make docker-up
```

Start the normal `deploy` profile separately for web and server. Configure both
profiles with the same environment file and network. Back up `cms_media` and
the CMS database; do not remove the volume during routine deployments.
