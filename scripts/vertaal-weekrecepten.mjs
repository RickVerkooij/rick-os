import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;
env.cacheDir = join(process.env.RUNNER_TEMP || tmpdir(), 'rick-os-vertaalmodel');

const input = JSON.parse(await readFile(process.argv[2], 'utf8'));
const unique = [...new Set(input)].sort((a, b) => a.length - b.length);
const options = { device: 'cpu', dtype: 'q8', session_options: { intraOpNumThreads: 2, interOpNumThreads: 1 } };
let model;
let languages = {};
try {
  model = await pipeline('translation', 'Xenova/opus-mt-en-nl', options);
  console.error('Compact Nederlands vertaalmodel geladen.');
} catch {
  model = await pipeline('translation', 'Xenova/nllb-200-distilled-600M', options);
  languages = { src_lang: 'eng_Latn', tgt_lang: 'nld_Latn' };
  console.error('Meertalig vertaalmodel geladen.');
}
try {
  const translated = new Map();
  for (let index = 0; index < unique.length; index += 8) {
    const texts = unique.slice(index, index + 8);
    const result = await model(texts, { ...languages, max_new_tokens: 220, num_beams: 1 });
    result.forEach((item, offset) => translated.set(texts[offset], item.translation_text.trim()));
    if (index % 80 === 0) console.error(`${translated.size}/${unique.length} openbare tekstregels vertaald.`);
  }
  process.stdout.write(JSON.stringify(input.map(value => translated.get(value))));
} finally {
  await model.dispose();
}
