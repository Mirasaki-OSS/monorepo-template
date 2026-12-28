import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
	AdditionalField as AdditionalFieldConfig,
	AdditionalFieldRenderProps,
} from '@better-auth-ui/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdditionalField } from '../src/components/auth/additional-field';

describe('custom additional fields', () => {
	it('provides controlled bindings and validates the latest value on blur', async () => {
		let bindings: AdditionalFieldRenderProps | undefined;
		let validated: unknown;
		const field: AdditionalFieldConfig = {
			name: 'score',
			type: 'number',
			label: 'Score',
			defaultValue: 3,
			validate: (value) => {
				validated = value;
			},
			render: (props) => {
				bindings = props;
				return null;
			},
		};

		const html = renderToStaticMarkup(
			createElement(AdditionalField, {
				name: field.name,
				field,
				isPending: true,
			})
		);
		assert.ok(bindings);
		assert.equal(bindings.value, 3);
		assert.equal(bindings.isPending, true);
		assert.equal(bindings.isInvalid, false);
		assert.match(html, /name="score" value="3"/);
		bindings.onChange(7);
		bindings.onBlur();
		await new Promise<void>((resolve) => setImmediate(resolve));
		assert.equal(validated, 7);
	});

	it('serializes boolean and date defaults for form submission', () => {
		for (const [type, defaultValue, expected] of [
			['boolean', false, 'false'],
			[
				'date',
				new Date('2026-01-02T03:04:05.000Z'),
				'2026-01-02T03:04:05.000Z',
			],
		] as const) {
			const field: AdditionalFieldConfig = {
				name: 'custom',
				type,
				label: 'Custom',
				defaultValue,
				render: () => null,
			};
			const html = renderToStaticMarkup(
				createElement(AdditionalField, { name: field.name, field })
			);
			assert.match(html, new RegExp(`name="custom" value="${expected}"`));
		}
	});
});
