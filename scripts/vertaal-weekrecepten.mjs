import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;
env.cacheDir = join(process.env.RUNNER_TEMP || tmpdir(), 'rick-os-vertaalmodel');

const input = JSON.parse(await readFile(process.argv[2], 'utf8'));
const model = await pipeline('translation', 'Xenova/nllb-200-distilled-600M', {
  device: 'cpu',
  dtype: 'q8'
});
try {
  const translated = [];
  for (let index = 0; index < input.length; index += 8) {
    const texts = input.slice(index, index + 8);
    const result = await model(texts, { src_lang: 'eng_Latn', tgt_lang: 'nld_Latn', max_new_tokens: 220, num_beams: 1 });
    translated.push(...result.map(item => item.translation_text.trim()));
  }
  process.stdout.write(JSON.stringify(translated));
} finally {
  await model.dispose();
}
