import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const base = process.env.CMS_TEST_URL;
const adminEmail = process.env.CMS_TEST_ADMIN_EMAIL;
const adminPassword = process.env.CMS_TEST_ADMIN_PASSWORD;
const web = process.env.CMS_TEST_WEB_URL;

test('CMS enforces editor permissions and published-only access', {
	skip: !base,
}, async () => {
	assert.ok(
		adminEmail && adminPassword,
		'CMS test administrator credentials are required'
	);
	const request = async (path: string, init?: RequestInit, token?: string) => {
		const headers = new Headers(init?.headers);
		if (token) headers.set('Authorization', `JWT ${token}`);
		const response = await fetch(new URL(path, base), { ...init, headers });
		const body = await response.json();
		return { response, body };
	};
	const json = (method: string, data: object): RequestInit => ({
		method,
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(data),
	});

	const admin = await request(
		'/api/users/login',
		json('POST', { email: adminEmail, password: adminPassword })
	);
	assert.equal(admin.response.status, 200);
	const adminToken: string = admin.body.token;
	const suffix = randomUUID();
	const secondBootstrap = await request(
		'/api/users/first-register',
		json('POST', {
			email: `bootstrap-${suffix}@example.test`,
			password: 'temporary-test-password',
		})
	);
	assert.equal(secondBootstrap.response.status, 403);
	const editorEmail = `editor-${suffix}@example.test`;
	const editorPassword = 'temporary-test-password';
	let editorId: number | undefined;
	let postId: number | undefined;
	let relatedPostId: number | undefined;
	let mediaId: number | undefined;
	let authorId: number | undefined;
	let otherAuthorId: number | undefined;
	let otherUserId: number | undefined;
	let tagId: number | undefined;
	let categoryId: number | undefined;
	try {
		const editor = await request(
			'/api/users',
			json('POST', {
				email: editorEmail,
				password: editorPassword,
			}),
			adminToken
		);
		assert.equal(editor.response.status, 201);
		editorId = editor.body.doc.id;
		assert.equal(editor.body.doc.role, 'cms-editor');
		const login = await request(
			'/api/users/login',
			json('POST', {
				email: editorEmail,
				password: editorPassword,
			})
		);
		assert.equal(login.response.status, 200);
		const editorToken: string = login.body.token;
		const profile = await request(
			'/api/authors',
			json('POST', {
				user: admin.body.user.id,
				name: 'Test editor',
				slug: `editor-${suffix}`,
				bio: 'Test author biography',
				website: 'https://example.test',
			}),
			editorToken
		);
		assert.equal(profile.response.status, 201, JSON.stringify(profile.body));
		authorId = profile.body.doc.id;
		const adminProfile = await request(
			`/api/authors/${authorId}?depth=0`,
			undefined,
			adminToken
		);
		assert.equal(adminProfile.body.user, editorId);
		const publicProfile = await request(`/api/authors/${authorId}`);
		assert.equal(publicProfile.response.status, 200);
		assert.equal(publicProfile.body.user, undefined);
		assert.equal(
			JSON.stringify(publicProfile.body).includes(editorEmail),
			false
		);
		const updateProfile = await request(
			`/api/authors/${authorId}`,
			json('PATCH', { bio: 'Updated biography' }),
			editorToken
		);
		assert.equal(updateProfile.response.status, 200);
		const unsafeProfile = await request(
			`/api/authors/${authorId}`,
			json('PATCH', { website: 'javascript:alert(1)' }),
			editorToken
		);
		assert.ok([400, 422].includes(unsafeProfile.response.status));
		const otherUser = await request(
			'/api/users',
			json('POST', {
				email: `other-${suffix}@example.test`,
				password: editorPassword,
				role: 'cms-editor',
			}),
			adminToken
		);
		assert.equal(otherUser.response.status, 201);
		otherUserId = otherUser.body.doc.id;
		const otherProfile = await request(
			'/api/authors',
			json('POST', {
				user: otherUserId,
				name: 'Other editor',
				slug: `other-${suffix}`,
			}),
			adminToken
		);
		assert.equal(
			otherProfile.response.status,
			201,
			JSON.stringify(otherProfile.body)
		);
		otherAuthorId = otherProfile.body.doc.id;
		const forbiddenProfile = await request(
			`/api/authors/${otherAuthorId}`,
			json('PATCH', { name: 'Hijacked' }),
			editorToken
		);
		assert.ok([403, 404].includes(forbiddenProfile.response.status));
		const deleteOtherUser = await request(
			`/api/users/${otherUserId}`,
			{ method: 'DELETE' },
			adminToken
		);
		assert.equal(deleteOtherUser.response.status, 200);
		otherUserId = undefined;
		const retainedProfile = await request(
			`/api/authors/${otherAuthorId}?depth=0`,
			undefined,
			adminToken
		);
		assert.equal(retainedProfile.response.status, 200);
		assert.equal(retainedProfile.body.user, null);
		const tag = await request(
			'/api/tags',
			json('POST', { name: 'Testing', slug: `testing-${suffix}` }),
			editorToken
		);
		assert.equal(tag.response.status, 201);
		tagId = tag.body.doc.id;
		const category = await request(
			'/api/categories',
			json('POST', { name: 'Guides', slug: `guides-${suffix}` }),
			editorToken
		);
		assert.equal(category.response.status, 201);
		categoryId = category.body.doc.id;
		const editorAdmin = await fetch(new URL('/admin', base), {
			headers: { Cookie: `payload-token=${editorToken}` },
			redirect: 'manual',
		});
		assert.equal(editorAdmin.status, 200);
		const denied = await request(
			'/api/users',
			json('POST', {
				email: `denied-${suffix}@example.test`,
				password: editorPassword,
				role: 'cms-admin',
			}),
			editorToken
		);
		assert.equal(denied.response.status, 403);
		const escalation = await request(
			`/api/users/${editorId}`,
			json('PATCH', { role: 'cms-admin' }),
			editorToken
		);
		assert.equal(escalation.response.status, 403);

		const content = {
			root: {
				type: 'root',
				version: 1,
				children: [
					{
						type: 'paragraph',
						version: 1,
						children: [
							{
								type: 'text',
								version: 1,
								text: 'Hello CMS',
								detail: 0,
								format: 0,
								mode: 'normal',
								style: '',
							},
						],
						direction: null,
						format: '',
						indent: 0,
						textFormat: 0,
						textStyle: '',
					},
				],
				direction: null,
				format: '',
				indent: 0,
			},
		};
		const created = await request(
			'/api/posts?draft=true',
			json('POST', {
				title: 'CMS test',
				slug: `test-${suffix}`,
				excerpt: 'Test excerpt',
				content,
				authors: [authorId, otherAuthorId],
				tags: [tagId],
				categories: [categoryId],
				seo: {
					title: 'Special SEO title',
					description: 'Special SEO description',
				},
				_status: 'draft',
			}),
			editorToken
		);
		assert.equal(created.response.status, 201, JSON.stringify(created.body));
		postId = created.body.doc.id;
		const hidden = await request(`/api/posts/${postId}`);
		assert.ok([403, 404].includes(hidden.response.status));
		if (web) {
			const draftPage = await fetch(new URL(`/blog/test-${suffix}`, web));
			assert.equal(draftPage.status, 404);
			const draftFeed = await fetch(new URL('/blog/feed.xml', web));
			assert.doesNotMatch(await draftFeed.text(), new RegExp(`test-${suffix}`));
		}
		const published = await request(
			`/api/posts/${postId}`,
			json('PATCH', { _status: 'published' }),
			editorToken
		);
		assert.equal(
			published.response.status,
			200,
			JSON.stringify(published.body)
		);
		const visible = await request(`/api/posts/${postId}`);
		assert.equal(visible.response.status, 200);
		assert.equal(visible.body.title, 'CMS test');
		assert.ok(visible.body.publishedAt);
		assert.equal(visible.body.authors[0].name, 'Test editor');
		assert.equal(visible.body.authors[0].user, undefined);
		assert.equal(visible.body.authors[1].name, 'Other editor');

		const form = new FormData();
		form.set('_payload', JSON.stringify({ alt: 'Test image' }));
		form.set(
			'file',
			new Blob(
				[
					Buffer.from(
						'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
						'base64'
					),
				],
				{ type: 'image/png' }
			),
			'test.png'
		);
		const media = await request(
			'/api/media',
			{ method: 'POST', body: form },
			editorToken
		);
		assert.equal(media.response.status, 201, JSON.stringify(media.body));
		mediaId = media.body.doc.id;
		const publicMedia = await fetch(new URL(media.body.doc.url, base));
		assert.equal(publicMedia.status, 200);
		const updateAvatar = await request(
			`/api/authors/${authorId}`,
			json('PATCH', {
				avatar: mediaId,
				socialLinks: [
					{ label: 'Profile', url: 'https://example.test/profile' },
				],
			}),
			editorToken
		);
		assert.equal(updateAvatar.response.status, 200);
		const updateCover = await request(
			`/api/posts/${postId}`,
			json('PATCH', {
				cover: mediaId,
				content: {
					root: {
						...content.root,
						children: [
							...content.root.children,
							{
								type: 'upload',
								version: 1,
								relationTo: 'media',
								value: mediaId,
								id: randomUUID(),
								fields: {},
								format: '',
							},
						],
					},
				},
			}),
			editorToken
		);
		assert.equal(updateCover.response.status, 200);
		const relatedPost = await request(
			'/api/posts',
			json('POST', {
				title: 'Related post',
				slug: `related-${suffix}`,
				excerpt: 'Related excerpt',
				content,
				tags: [tagId],
				_status: 'published',
			}),
			editorToken
		);
		assert.equal(
			relatedPost.response.status,
			201,
			JSON.stringify(relatedPost.body)
		);
		relatedPostId = relatedPost.body.doc.id;
		if (web) {
			const listing = await fetch(new URL('/blog', web));
			assert.equal(listing.status, 200);
			assert.match(await listing.text(), new RegExp(`test-${suffix}`));
			const page = await fetch(new URL(`/blog/test-${suffix}`, web));
			assert.equal(page.status, 200);
			const html = await page.text();
			assert.match(html, /Hello CMS/);
			assert.match(html, /Test image/);
			assert.ok((html.match(/alt="Test image"/g) ?? []).length >= 1);
			assert.ok((html.match(/api\/media\/file/g) ?? []).length >= 2);
			assert.match(html, /Special SEO title/);
			assert.match(html, /Test editor/);
			assert.match(html, /Related post/);
			assert.match(html, /api\/media\/file/);
			const authorPage = await fetch(
				new URL(`/blog/authors/editor-${suffix}`, web)
			);
			assert.equal(authorPage.status, 200);
			const authorHtml = await authorPage.text();
			assert.match(authorHtml, /Updated biography/);
			assert.match(authorHtml, /example\.test\/profile/);
			assert.match(authorHtml, /alt="Test image"/);
			const filtered = await fetch(
				new URL(
					`/blog?q=CMS&tag=testing-${suffix}&category=guides-${suffix}`,
					web
				)
			);
			assert.equal(filtered.status, 200);
			assert.match(await filtered.text(), new RegExp(`test-${suffix}`));
			const feed = await fetch(new URL('/blog/feed.xml', web));
			assert.equal(feed.status, 200);
			assert.match(
				feed.headers.get('content-type') ?? '',
				/application\/rss\+xml/
			);
			assert.match(await feed.text(), new RegExp(`test-${suffix}`));
		}
	} finally {
		for (const [collection, id] of [
			['posts', postId],
			['posts', relatedPostId],
			['authors', authorId],
			['authors', otherAuthorId],
			['tags', tagId],
			['categories', categoryId],
			['media', mediaId],
			['users', editorId],
			['users', otherUserId],
		] as const) {
			if (id !== undefined) {
				const result = await request(
					`/api/${collection}/${id}`,
					{ method: 'DELETE' },
					adminToken
				);
				assert.equal(
					result.response.status,
					200,
					`Failed to clean up ${collection}/${id}`
				);
			}
		}
	}
});
