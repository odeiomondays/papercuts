// The post in the feed: the day's boss and how the day is going; START CUTTING opens the game.
import { context, requestExpandedMode } from '@devvit/web/client';
import { makeChallenge, todayUTC } from '../../../src/core/daily';
import type { DayResponse } from '../shared/api';

function postDate(): string | null {
  try {
    const d = context.postData?.date;
    return typeof d === 'string' ? d : null;
  } catch {
    return null; // outside Reddit (a local check): no post context
  }
}
const date = postDate() ?? todayUTC();
const ch = makeChallenge(date);
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const [y, m, d] = date.split('-');
$('.date').textContent = `${d}.${m}.${y}`;
$('.name').textContent = ch.name;

$('.play').addEventListener('click', (e) => requestExpandedMode(e, 'game'));

async function stats() {
  try {
    const r = await fetch(`/api/day?date=${date}`);
    if (!r.ok) return;
    const day = (await r.json()) as DayResponse;
    const mine = day.mine ? (day.mine.won ? `you won in ${day.mine.turns} turns · ` : `you cut ${day.mine.pct}% · `) : '';
    const all = day.plays ? `${day.plays} played · ${day.wins} beat it` : 'be the first to cut it';
    $('.stats').textContent = mine + all;
  } catch {
    // no numbers: the card still works
  }
}
void stats();
