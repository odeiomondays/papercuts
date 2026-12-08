// The game in the expanded post: the same game as the web build (../src/proto), on the post's day.
import { context } from '@devvit/web/client';
import '../../../src/proto/style.css';
import type { ResultRequest } from '../shared/api';

// the post's day (set when it was posted), so an old post keeps its boss; the game reads ?date=,
function postDate(): string | null {
  try {
    const d = context.postData?.date;
    return typeof d === 'string' ? d : null;
  } catch {
    return null; // outside Reddit (a local check): no post context
  }
}
const date = postDate() ?? null;
// and the animations always run: they are the game (a system's reduced-motion setting would cut
// the boss's idle moves and the cut-outs' climb out of the box)
{
  const url = new URL(location.href);
  if (date) url.searchParams.set('date', date);
  url.searchParams.set('motion', '1');
  try {
    history.replaceState(history.state, '', url);
  } catch {
    // no history in this frame: the game falls back to today
  }
}

// a finished game is counted for the day (once per player; the server keeps the first)
addEventListener('papercuts:end', (e) => {
  const d = (e as CustomEvent<ResultRequest>).detail;
  void fetch('/api/result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }).catch(() => {});
});

await import('../../../src/proto/main');
