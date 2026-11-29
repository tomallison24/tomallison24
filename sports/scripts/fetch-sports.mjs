// Sports' data, made on each publishing run (.github/workflows/news.yml) and locally with
// `node sports/scripts/fetch-sports.mjs`:
//   ../data/scores.json  the saved copy of every scoreboard and the fixtures coming up (fetch-scores.mjs)
//   ../data/news.json    the sport headlines, from the feeds in ../feeds.json. News' own reader does the work
//                        (news/scripts/fetch-news.mjs, with FEEDS_ROOT set to this app), so both apps read
//                        feeds, merge duplicates and fall back to the last run's copy the same way.
// The scores first: the headlines' reader ends the run itself when every feed fails.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
try {
  const { saveScores } = await import('./fetch-scores.mjs');
  await saveScores();
} catch (err) {
  console.log(`Scores copy skipped: ${err.message}`);
}
process.env.FEEDS_ROOT = ROOT;
await import('../../news/scripts/fetch-news.mjs');
