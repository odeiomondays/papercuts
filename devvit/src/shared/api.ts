// What the client and the server send each other.

/** One player's result for a day's boss. */
export type Result = { won: boolean; turns: number; pct: number };

/** A day's board: how many played and won, and this player's own result if they have one. */
export type DayResponse = {
  type: 'day';
  date: string;
  username: string | null;
  plays: number;
  wins: number;
  mine: Result | null;
};

export type ResultRequest = Result & { date: string };
