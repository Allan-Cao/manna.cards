import { describe, expect, it } from 'vitest';
import {
	cleanAnswer,
	cleanAnswerLines,
	cleanQuestion,
	convertCompendium,
	convertFairview,
	convertShorterCatechism
} from './build-catechisms.ts';

describe('cleanAnswer', () => {
	it('collapses whitespace and strips markers', () => {
		expect(cleanAnswer('  God,[1]  and   man.[2] ')).toBe('God, and man.');
	});
	it('removes space before punctuation', () => {
		expect(cleanAnswer('The work of creation , is good ; and right : yes .')).toBe(
			'The work of creation, is good; and right: yes.'
		);
		expect(cleanAnswer('Is it so ? Yes !')).toBe('Is it so? Yes!');
	});
	it('adds a final period only when missing', () => {
		expect(cleanAnswer('God is first')).toBe('God is first.');
		expect(cleanAnswer('Is it so?')).toBe('Is it so?');
		expect(cleanAnswer('He said "Amen."')).toBe('He said "Amen."');
	});
});

describe('cleanAnswerLines', () => {
	it('cleans each line, keeps the line breaks and ends the last line with punctuation', () => {
		expect(
			cleanAnswerLines('That  is  so ,  as  follows :\nI. Thou  shalt\nII. Thou  shalt  not')
		).toBe('That is so, as follows:\nI. Thou shalt\nII. Thou shalt not.');
	});
});

describe('cleanQuestion', () => {
	it('collapses whitespace and removes space before punctuation', () => {
		expect(cleanQuestion('  What is  sin ,  and transgression ? ')).toBe(
			'What is sin, and transgression?'
		);
	});
});

describe('convertFairview', () => {
	const small = {
		id: 'bcc' as const,
		short: 'BCC',
		name: 'Small',
		count: 3,
		credit: 'Small, used by permission.',
		sections: [
			{ heading: 'Start', first: 1 },
			{ heading: 'Ten Things', first: 3 }
		]
	};
	const qa = (n: number, q: string, a: string) =>
		`<h5 class="wp-block-heading">${n}. ${q}</h5>\n<p class="wp-block-paragraph">${a}</p>`;
	const page = (
		questions: string[],
		headings = ['Questions about Start', 'Questions about the 10 Things']
	) =>
		`<article><h4>${headings[0]}</h4><p><a href="#toc">Back to Contents</a></p>
${questions.slice(0, 2).join('\n')}
<h5><span>${headings[1]}</span></h5>
${questions.slice(2).join('\n')}
</article>`;
	const good = [
		qa(1, 'Who made you?', 'God made me. (Gen 2:7, 21-22)'),
		qa(2, 'What&#8217;s next?', 'God&#8217;s &#8220;word&#8221;. (Rom 6:3-4).'),
		qa(3, 'How many?', 'Six.')
	];

	it('converts questions, answers and proofs, crediting the source', () => {
		expect(convertFairview(page(good), small, [3])).toEqual({
			id: 'bcc',
			source: 'Small, used by permission.',
			questions: [
				{
					n: 1,
					q: 'Who made you?',
					a: 'God made me.',
					proofs: ['Genesis 2:7', 'Genesis 2:21–22']
				},
				{ n: 2, q: "What's next?", a: 'God\'s "word".', proofs: ['Romans 6:3–4'] },
				{ n: 3, q: 'How many?', a: 'Six.', proofs: [] }
			]
		});
	});
	it('rejects a wrong count or numbering', () => {
		expect(() => convertFairview(page(good), { ...small, count: 4 }, [3])).toThrow(/expected 4/);
		const skipped = [good[0], qa(3, 'Two?', 'Yes. (Gen 1:1)'), good[2]];
		expect(() => convertFairview(page(skipped), small, [3])).toThrow(/numbered 3/);
	});
	it('rejects a missing or unexpected proof list', () => {
		expect(() => convertFairview(page(good), small, [])).toThrow(/question 3 has no proof/);
		expect(() => convertFairview(page(good), small, [2, 3])).toThrow(/question 2 has proofs/);
	});
	it('rejects an unknown book', () => {
		const bad = [good[0], qa(2, 'Q?', 'A. (Hezek 1:1)'), good[2]];
		expect(() => convertFairview(page(bad), small, [3])).toThrow(/Hezek/);
	});
	it.each(['Matt 99:99', 'Gen 3:9-2', 'Rom 5:22a'])('rejects %s, which does not exist', (ref) => {
		const bad = [good[0], qa(2, 'Q?', `A. (${ref})`), good[2]];
		expect(() => convertFairview(page(bad), small, [3])).toThrow(/bcc: question 2: /);
	});
	it('accepts part-verse letters', () => {
		const parts = [good[0], qa(2, 'Q?', 'A. (Rom 5:19a; Matt 6:10b,c)'), good[2]];
		expect(convertFairview(page(parts), small, [3]).questions[1].proofs).toEqual([
			'Romans 5:19a',
			'Matthew 6:10bc'
		]);
	});
	it('rejects sections that start elsewhere than the registry says', () => {
		const moved = { ...small, sections: [small.sections[0], { heading: 'Ten Things', first: 2 }] };
		expect(() => convertFairview(page(good), moved, [3])).toThrow(/sections/);
	});
});

describe('convertCompendium', () => {
	const small = {
		id: 'hsc' as const,
		short: 'HSC',
		name: 'Small',
		count: 3,
		credit: 'Small, public domain.',
		sections: [
			{ heading: 'Introduction', first: 1 },
			{ heading: 'Misery', first: 2 }
		]
	};
	const book = (q3 = 'Q.  3.  How  then ?') => `Psalms
A  COMPENDIUM
OF  THE  LORD.
Question  1.  How  many  things  are  necessary ?
Answer.  Three :  first,  how  great  my  sins  are

THE  FIRST  PART.
Of  the  Misery  of  Man.
Q.  2.  Whence  knowest  thou  it?
A.  Out  of  the  law,  Heb.  2 :  17,  as  follows :
I.  Com.  Thou  shalt  have  no  other  gods.
COMPENDIUM.  29
${q3}
A.  Thus.
When  those  who  are  inclined  to  become  members
CONFESSION`;

	const cites = { 2: [{ from: ', Heb. 2:17, as', to: ', as', ref: 'Heb 2:17' }] };

	it('reads the Compendium, keeping line breaks in lists and moving citations into proofs', () => {
		expect(convertCompendium(book(), small, [], cites)).toEqual({
			id: 'hsc',
			source: 'Small, public domain.',
			questions: [
				{
					n: 1,
					q: 'How many things are necessary?',
					a: 'Three: first, how great my sins are.',
					proofs: []
				},
				{
					n: 2,
					q: 'Whence knowest thou it?',
					a: 'Out of the law, as follows:\nI. Com. Thou shalt have no other gods.',
					proofs: ['Hebrews 2:17']
				},
				{ n: 3, q: 'How then?', a: 'Thus.', proofs: [] }
			]
		});
	});
	it('adds the editorial proofs it is given after the printed ones', () => {
		const text = convertCompendium(book(), small, [], cites, { 3: 'Gal 3:10' });
		expect(text.questions.map((q) => q.proofs)).toEqual([[], ['Hebrews 2:17'], ['Galatians 3:10']]);
		expect(() => convertCompendium(book(), small, [], cites, { 2: 'Gal 3:10' })).toThrow(
			/question 2/
		);
	});
	it('rejects a proof that does not exist', () => {
		expect(() => convertCompendium(book(), small, [], cites, { 3: 'Matt 99:99' })).toThrow(
			/hsc: question 3: Matthew 99:99/
		);
	});
	it('applies the fixes it is given', () => {
		const fixed = convertCompendium(
			book('Q.  S.  How  then ?'),
			small,
			[['Q. S.', 'Q. 3.']],
			cites
		);
		expect(fixed.questions[2].n).toBe(3);
	});
	it('rejects a wrong count or numbering', () => {
		expect(() => convertCompendium(book(), { ...small, count: 4 }, [], cites)).toThrow(
			/expected 4/
		);
		expect(() => convertCompendium(book('Q.  4.  How  then ?'), small, [], cites)).toThrow(
			/numbered 4/
		);
	});
	it('rejects parts that start elsewhere than the registry says', () => {
		const moved = { ...small, sections: [small.sections[0], { heading: 'Misery', first: 3 }] };
		expect(() => convertCompendium(book(), moved, [], cites)).toThrow(/sections/);
	});
});

describe('convertShorterCatechism', () => {
	const small = { id: 'wsc' as const, short: 'WSC', name: 'Small', count: 3 };
	const creeds = {
		Data: [
			{ Number: 1, Question: 'What is the chief end of man?', Answer: 'To glorify God.' },
			{ Number: 2, Question: 'How doth God execute his decrees?', Answer: 'In his works' },
			{ Number: 3, Question: 'What is sin?', Answer: 'Any want of conformity.' }
		]
	};
	const question = (q: string, notes: string[]) =>
		`<div type="question"><head>Q. <hi>${q}</hi></head><p>A. Text ${notes
			.map((n) => `<note place="margin">${n}</note>`)
			.join(', ')}.</p></div>`;
	const tei = (notes: string[][] = [['1 Cor. 10 31. Rom. 11. 36'], [], ['1 Ioh. 3. 4']]) =>
		`<TEI><div type="text"><head>THE SHORTER CATECHISM, First agreed upon</head>
${question('What is the chief end of man?', notes[0])}
${question('How doth God execute his Decrees?', notes[1])}
${question('What is sin?', notes[2])}
</div></TEI>`;

	it('takes the text from Creeds.json and the proofs from the margin, naming both sources', () => {
		expect(convertShorterCatechism(creeds, tei(), small, [2], {})).toEqual({
			id: 'wsc',
			source:
				'Creeds.json (public domain); proofs from The Confession of Faith and Catechisms (London: Robert Bostock, 1649), EEBO-TCP A80320 (CC0)',
			questions: [
				{
					n: 1,
					q: 'What is the chief end of man?',
					a: 'To glorify God.',
					proofs: ['1 Corinthians 10:31', 'Romans 11:36']
				},
				{ n: 2, q: 'How doth God execute his decrees?', a: 'In his works.', proofs: [] },
				{ n: 3, q: 'What is sin?', a: 'Any want of conformity.', proofs: ['1 John 3:4'] }
			]
		});
	});
	it('rejects a wrong count, bad numbering and empty text', () => {
		const convert = (data: typeof creeds.Data) =>
			convertShorterCatechism({ Data: data }, tei(), small, [2], {});
		const [first, ...rest] = creeds.Data;
		expect(() => convert(rest)).toThrow(/expected 3 questions/);
		expect(() => convert([{ ...first, Number: 5 }, ...rest])).toThrow(/numbered 5/);
		expect(() => convert([{ ...first, Answer: ' ' }, ...rest])).toThrow(/empty/);
	});
	it('rejects a wrong count, bad numbering and empty text', () => {
		const convert = (data: typeof creeds.Data) =>
			convertShorterCatechism({ Data: data }, tei(), small, [2], {});
		const [first, ...rest] = creeds.Data;
		expect(() => convert(rest)).toThrow(/expected 3 questions/);
		expect(() => convert([{ ...first, Number: 5 }, ...rest])).toThrow(/numbered 5/);
		expect(() => convert([{ ...first, Answer: ' ' }, ...rest])).toThrow(/empty/);
	});
	it('applies the fixes it is given', () => {
		const misprint = tei([['1 Cor. 10 31. Rom. 11. 36'], [], ['1 Ioh. 3. 40']]);
		expect(() => convertShorterCatechism(creeds, misprint, small, [2], {})).toThrow(
			/question 3: 1 John 3:40.*1 John 3 has 24 verses/
		);
		const fixed = convertShorterCatechism(creeds, misprint, small, [2], {
			3: [['3. 40', '3. 4']]
		});
		expect(fixed.questions[2].proofs).toEqual(['1 John 3:4']);
	});
	it('rejects a missing or unexpected proof list', () => {
		expect(() => convertShorterCatechism(creeds, tei(), small, [], {})).toThrow(
			/question 2 has no proof/
		);
		expect(() => convertShorterCatechism(creeds, tei(), small, [2, 3], {})).toThrow(
			/question 3 has proofs/
		);
	});
	it('rejects a printing whose questions do not line up with the text', () => {
		const swapped = tei().replace('What is sin?', 'What is the work of creation?');
		expect(() => convertShorterCatechism(creeds, swapped, small, [2], {})).toThrow(
			/question 3 .*does not match/
		);
		const short = tei().replace(/<div type="question"><head>Q. <hi>What is sin[\s\S]*?<\/div>/, '');
		expect(() => convertShorterCatechism(creeds, short, small, [2], {})).toThrow(
			/2 questions in the printing, 3 in the text/
		);
	});
});
