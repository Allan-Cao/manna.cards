import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { FIELD_NAMES, MODEL_ID, noteTypeJson } from './notetype.ts';

it('never changes its id, name or fields: that would strand the review history of every deck', () => {
	expect(MODEL_ID).toBe(1_794_614_401);
	expect(FIELD_NAMES).toEqual(['Reference', 'Context', 'Answer', 'Hint', 'Info']);
	const { id, name, flds } = noteTypeJson(1);
	expect({ id, name, fields: flds.map((f) => f.name) }).toEqual({
		id: MODEL_ID,
		name: 'Bible Memorization',
		fields: [...FIELD_NAMES]
	});
});

it('gets a new modification time whenever the template or CSS changes', () => {
	// If this fails, set NOTETYPE_MOD to `date +%s`, or Anki never takes the change. Then update both.
	const { tmpls, css, mod } = noteTypeJson(1);
	const hash = createHash('sha256')
		.update(JSON.stringify([tmpls[0].qfmt, tmpls[0].afmt, css]))
		.digest('hex');
	expect({ hash, mod }).toEqual({
		hash: '31d257e7c8f5ecb611aa377853c50bcbf6f9295116420f26e324ac4efc91cbef',
		mod: 1_794_808_514
	});
});
