import { Hono } from 'hono';
import { reddit, redis } from '@devvit/web/server';
import type { DayResponse, Result, ResultRequest } from '../../shared/api';

export const api = new Hono();

const DATE = /^\d{4}-\d\d-\d\d$/;
const dayKey = (date: string) => `day:${date}`;
const resultsKey = (date: string) => `results:${date}`;

async function day(date: string, username: string | null): Promise<DayResponse> {
  const [counts, mine] = await Promise.all([
    redis.hGetAll(dayKey(date)),
    username ? redis.hGet(resultsKey(date), username) : Promise.resolve(undefined),
  ]);
  return {
    type: 'day',
    date,
    username,
    plays: Number(counts.plays ?? 0),
    wins: Number(counts.wins ?? 0),
    mine: mine ? (JSON.parse(mine) as Result) : null,
  };
}

/** A day's numbers, and the player's own result. */
api.get('/day', async (c) => {
  const date = c.req.query('date') ?? '';
  if (!DATE.test(date)) return c.json({ status: 'error', message: 'bad date' }, 400);
  const username = (await reddit.getCurrentUsername()) ?? null;
  return c.json(await day(date, username));
});

/** A finished game: counted once per player and day (the first result stands). */
api.post('/result', async (c) => {
  const body = await c.req.json<ResultRequest>();
  if (!DATE.test(body.date ?? '')) return c.json({ status: 'error', message: 'bad date' }, 400);
  const username = (await reddit.getCurrentUsername()) ?? null;
  if (username) {
    const result: Result = { won: !!body.won, turns: Math.max(0, Math.floor(body.turns || 0)), pct: Math.max(0, Math.min(100, Math.round(body.pct || 0))) };
    const fresh = await redis.hSetNX(resultsKey(body.date), username, JSON.stringify(result));
    if (fresh) {
      await redis.hIncrBy(dayKey(body.date), 'plays', 1);
      if (result.won) await redis.hIncrBy(dayKey(body.date), 'wins', 1);
    }
  }
  return c.json(await day(body.date, username));
});
