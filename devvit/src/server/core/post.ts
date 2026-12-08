import { context, reddit, redis } from '@devvit/web/server';
import { makeChallenge, todayUTC } from '../../../../src/core/daily';

/** Posts a day's boss (today's by default) and remembers the post, one per day. The post carries
 * its date, so it keeps that day's boss after midnight. */
export async function createPost(date = todayUTC()) {
  const ch = makeChallenge(date);
  const post = await reddit.submitCustomPost({
    title: `PAPERCUTS ${date}: cut ${ch.name} to pieces`,
    postData: { date },
    textFallback: { text: `Today's PAPERCUTS boss is ${ch.name}. Open this post on new Reddit or the app to play.` },
  });
  await redis.set(`post:${context.subredditName}:${date}`, post.id);
  return post;
}

/** The daily post: once a day (the scheduler), skipped if today's is already up. */
export async function createDailyPost() {
  const date = todayUTC();
  if (await redis.get(`post:${context.subredditName}:${date}`)) return null;
  return createPost(date);
}
