/**
 * The single Anki note type used by every deck this app exports. Fields hold HTML (render.ts);
 * Reference is plain text, as it is the sort field. Cards must inherit Anki's own font, colours and
 * night mode, so set none here.
 */

/** Fixed forever: Anki identifies the note type by it across every deck and export. */
export const MODEL_ID = 1_794_614_401;

/**
 * FROZEN FOREVER, names and order: Anki only updates notes in place when the note type has the same
 * fields as the one in the collection. Changing it strands every user's review history.
 */
export const FIELD_NAMES = ['Reference', 'Context', 'Answer', 'Hint', 'Info'] as const;

/**
 * Set to `date +%s` on every change to QFMT, AFMT or CSS: Anki replaces its copy of the note type
 * only with a newer one, and a user's own edit of it counts as its time.
 */
export const NOTETYPE_MOD = 1_794_808_514;

const QFMT = `<div class="reference">{{Reference}}</div>
{{#Context}}<div class="context">{{Context}}</div>{{/Context}}
{{#Hint}}<div class="hint-wrap">{{hint:Hint}}</div>{{/Hint}}`;

const AFMT = `{{FrontSide}}
<hr id="answer">
<div class="answer">{{Answer}}</div>
{{#Info}}<div class="info">{{Info}}</div>{{/Info}}`;

const CSS = `.line { display: block; }
.i1 { padding-left: 1.5em; }
.i2 { padding-left: 3em; }
.i3 { padding-left: 4.5em; }
.para { margin-top: 0.75em; }
.vn { font-size: 0.6em; vertical-align: super; line-height: 0; opacity: 0.7; padding-right: 0.15em; }
.title, .selah { font-style: italic; font-size: 0.85em; }
.selah { opacity: 0.7; }
.context { opacity: 0.6; margin-top: 0.5em; }
.hint-wrap { margin-top: 0.75em; }
.info { font-size: 0.75em; opacity: 0.7; margin-top: 1.5em; }
`;

/** The note type as stored in the `models` column of a schema 11 collection. */
export function noteTypeJson(deckId: number) {
	return {
		id: MODEL_ID,
		name: 'Bible Memorization',
		type: 0,
		mod: NOTETYPE_MOD,
		usn: -1,
		sortf: 0,
		did: deckId,
		tmpls: [
			{
				name: 'Recall',
				ord: 0,
				qfmt: QFMT,
				afmt: AFMT,
				bqfmt: '',
				bafmt: '',
				did: null,
				bfont: '',
				bsize: 0
			}
		],
		// Font and size are those of Anki's editor, not of the card.
		flds: FIELD_NAMES.map((name, ord) => ({
			name,
			ord,
			sticky: false,
			rtl: false,
			font: 'Arial',
			size: 20,
			media: []
		})),
		css: CSS,
		latexPre:
			'\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n' +
			'\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n' +
			'\\begin{document}\n',
		latexPost: '\\end{document}',
		latexsvg: false,
		// The front always shows Reference, so a card exists whenever Reference is non-empty.
		req: [[0, 'all', [0]]],
		tags: [],
		vers: []
	};
}
