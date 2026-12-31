import { type ControlStatsResponse, usersGetSelfControlStats } from '#lib/api/index.js';

export interface ControlStatsQuery {
  tz: string;
  from?: Temporal.PlainDate;
  to?: Temporal.PlainDate;
}

/** Loads the user's control statistics for a range of days, both ends included. */
export function fetchControlStats(query: ControlStatsQuery): Promise<ControlStatsResponse> {
  return usersGetSelfControlStats({
    query,
    // The generated serializer drops Temporal values, so the dates are sent as ISO strings.
    querySerializer: (params) => {
      const search = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) search.set(key, String(value));
      }
      return search.toString();
    },
  });
}
