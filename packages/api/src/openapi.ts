const openapiDocument = {
	openapi: '3.2.0',
	info: {
		title: 'Monorepo Server API',
		version: '1.0.0',
		description:
			'HTTP endpoints exposed by the monorepo server. The typed tRPC API is available separately at /api/v1/trpc.',
	},
	servers: [
		{
			url: 'http://localhost:4000',
			description: 'Local development server',
		},
	],
	tags: [
		{
			name: 'Health',
		},
		{
			name: 'Frontend Errors',
		},
		{
			name: 'Object Storage',
		},
	],
	paths: {
		'/': {
			get: {
				tags: ['Health'],
				operationId: 'healthCheck',
				summary: 'Check server health',
				responses: {
					'200': {
						description: 'The server is healthy.',
						content: {
							'text/plain': {
								schema: {
									type: 'string',
									example: 'OK',
								},
							},
						},
					},
				},
			},
		},
		'/api/v1/frontend-errors': {
			post: {
				tags: ['Frontend Errors'],
				operationId: 'reportFrontendError',
				summary: 'Report a frontend error',
				description:
					'Accepts reports only from the configured CORS origin. Reports are logged as untrusted data and may contain sensitive information.',
				requestBody: {
					required: true,
					content: {
						'application/json': {
							schema: {
								type: 'object',
								additionalProperties: false,
								required: ['name', 'message'],
								properties: {
									name: {
										type: 'string',
										minLength: 1,
										maxLength: 128,
									},
									message: {
										type: 'string',
										maxLength: 2048,
									},
									stack: {
										type: 'string',
										maxLength: 8192,
									},
									digest: {
										type: 'string',
										maxLength: 256,
									},
								},
							},
						},
					},
				},
				responses: {
					'204': {
						description: 'The report was accepted.',
					},
					'400': {
						$ref: '#/components/responses/BadRequest',
					},
					'403': {
						$ref: '#/components/responses/Forbidden',
					},
					'413': {
						$ref: '#/components/responses/PayloadTooLarge',
					},
					'415': {
						$ref: '#/components/responses/UnsupportedMediaType',
					},
					'429': {
						$ref: '#/components/responses/TooManyRequests',
					},
					'503': {
						$ref: '#/components/responses/ServiceUnavailable',
					},
				},
			},
		},
		'/api/v1/storage/{profile}': {
			parameters: [
				{
					name: 'profile',
					in: 'path',
					required: true,
					schema: {
						type: 'string',
					},
					description: 'A configured storage profile, such as avatar.',
				},
			],
			get: {
				tags: ['Object Storage'],
				operationId: 'getStorageProfile',
				summary: 'Get profile upload constraints',
				responses: {
					'200': {
						description: 'The MIME types accepted by this profile.',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									required: ['allowedMimeTypes'],
									properties: {
										allowedMimeTypes: {
											type: 'array',
											items: {
												type: 'string',
											},
										},
									},
								},
							},
						},
					},
					'404': {
						$ref: '#/components/responses/NotFound',
					},
				},
			},
			post: {
				tags: ['Object Storage'],
				operationId: 'uploadStorageObject',
				summary: 'Upload an object',
				description:
					"Requires an authenticated session and the configured Origin. The request body must respect the selected profile's MIME type and size constraints.",
				requestBody: {
					required: true,
					content: {
						'application/octet-stream': {
							schema: {
								type: 'string',
								format: 'binary',
							},
						},
					},
				},
				responses: {
					'201': {
						description: 'The object was uploaded.',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									required: ['url'],
									properties: {
										url: {
											type: 'string',
											format: 'uri',
										},
									},
								},
							},
						},
					},
					'400': {
						$ref: '#/components/responses/BadRequest',
					},
					'401': {
						$ref: '#/components/responses/Unauthorized',
					},
					'403': {
						$ref: '#/components/responses/Forbidden',
					},
					'404': {
						$ref: '#/components/responses/NotFound',
					},
					'500': {
						$ref: '#/components/responses/ServerError',
					},
				},
			},
		},
		'/api/v1/storage/{profile}/{owner}/{key}': {
			parameters: [
				{
					name: 'profile',
					in: 'path',
					required: true,
					schema: {
						type: 'string',
					},
				},
				{
					name: 'owner',
					in: 'path',
					required: true,
					schema: {
						type: 'string',
					},
					description: 'The owner ID returned by the authenticated user.',
				},
				{
					name: 'key',
					in: 'path',
					required: true,
					schema: {
						type: 'string',
						format: 'uuid',
					},
				},
			],
			get: {
				tags: ['Object Storage'],
				operationId: 'getStorageObject',
				summary: 'Read an object',
				description:
					"Objects with public visibility can be read without a session. Private objects require the owner's authenticated session.",
				responses: {
					'200': {
						description:
							"The stored object. The response Content-Type is the uploaded object's media type.",
						content: {
							'application/octet-stream': {
								schema: {
									type: 'string',
									format: 'binary',
								},
							},
						},
					},
					'400': {
						$ref: '#/components/responses/BadRequest',
					},
					'403': {
						$ref: '#/components/responses/Forbidden',
					},
					'404': {
						$ref: '#/components/responses/NotFound',
					},
					'500': {
						$ref: '#/components/responses/ServerError',
					},
				},
			},
			delete: {
				tags: ['Object Storage'],
				operationId: 'deleteStorageObject',
				summary: 'Delete an object',
				description:
					'Requires an authenticated session belonging to the object owner and the configured Origin.',
				responses: {
					'204': {
						description: 'The object was deleted.',
					},
					'400': {
						$ref: '#/components/responses/BadRequest',
					},
					'401': {
						$ref: '#/components/responses/Unauthorized',
					},
					'403': {
						$ref: '#/components/responses/Forbidden',
					},
					'404': {
						$ref: '#/components/responses/NotFound',
					},
					'500': {
						$ref: '#/components/responses/ServerError',
					},
				},
			},
		},
	},
	components: {
		responses: {
			BadRequest: {
				description: 'The request is invalid.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			Forbidden: {
				description:
					'The request origin is not allowed or the caller lacks access.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			NotFound: {
				description: 'The profile or object does not exist.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			PayloadTooLarge: {
				description: 'The request body exceeds the allowed size.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			UnsupportedMediaType: {
				description: 'The request Content-Type is not supported.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			TooManyRequests: {
				description:
					'The rate limit was exceeded. The Retry-After header is set to 60 seconds.',
				headers: {
					'Retry-After': {
						schema: {
							type: 'string',
							example: '60',
						},
					},
				},
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			ServiceUnavailable: {
				description:
					'The frontend error reporting rate limiter is unavailable.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			Unauthorized: {
				description: 'An authenticated session is required.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
			ServerError: {
				description: 'The storage service could not complete the request.',
				content: {
					'application/json': {
						schema: {
							$ref: '#/components/schemas/Error',
						},
					},
				},
			},
		},
		schemas: {
			Error: {
				type: 'object',
				required: ['error'],
				properties: {
					error: {
						type: 'string',
					},
				},
			},
		},
	},
};

export default openapiDocument;
