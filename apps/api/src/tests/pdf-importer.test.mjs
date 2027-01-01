import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TextEncoder } from 'node:util';
import {
  extractTextFromPdfBuffer,
  parseDietSuggestionsFromText,
  parseWorkoutSuggestionsFromText,
} from '../../../web/src/shared/utils/pdfText.ts';

describe('PDF importer unit tests: malformed files and text parsing resilience', () => {
  it('rejects empty, truncated or non-PDF buffers cleanly without hanging', async () => {
    await assert.rejects(
      () => extractTextFromPdfBuffer(new ArrayBuffer(0)),
      /vazio ou corrompido/i
    );

    const truncated = new TextEncoder().encode('%PD').buffer;
    await assert.rejects(
      () => extractTextFromPdfBuffer(truncated),
      /vazio ou corrompido/i
    );

    const fakePdf = new TextEncoder().encode(
      '<html><body>Not a real PDF file</body></html>'
    ).buffer;
    await assert.rejects(
      () => extractTextFromPdfBuffer(fakePdf),
      /cabeçalho PDF não encontrado/i
    );
  });

  it('handles malformed, noisy or empty diet/workout PDF text without throwing', () => {
    assert.deepEqual(parseDietSuggestionsFromText(''), []);
    assert.deepEqual(parseDietSuggestionsFromText('   \n\t\n  '), []);
    assert.deepEqual(
      parseDietSuggestionsFromText(
        'Página 1/2\nCRN-3 12345\n(11) 99999-9999\n\u0000\uFFFD'
      ),
      []
    );

    assert.deepEqual(parseWorkoutSuggestionsFromText(''), []);
    assert.deepEqual(
      parseWorkoutSuggestionsFromText('texto aleatório sem séries\n\u0000'),
      []
    );

    const validDiet = parseDietSuggestionsFromText(
      'Segunda-feira\nCafé da manhã: Ovos mexidos com aveia\nAlmoço: Frango grelhado com arroz integral'
    );
    assert.ok(validDiet.length >= 2);

    const validWorkout = parseWorkoutSuggestionsFromText(
      'Treino A\nSupino reto 4x10 60kg\nAgachamento livre 3x12 80kg'
    );
    assert.ok(validWorkout.length >= 2);
    assert.equal(validWorkout[0].sets, 4);
    assert.equal(validWorkout[0].reps, 10);
  });
});
