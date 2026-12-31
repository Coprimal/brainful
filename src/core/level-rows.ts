import type { Level } from "./level.ts";

// All SQL that writes the generated levels (migrations/0016_levels.sql), for
// the Worker and the scripts. Every parameter is a string, because the command
// that writes to the remote database takes only text: the SQL casts them.

export type Statement = { sql: string; params: string[] };

/** A generated level before its release. */
export type LevelRow = Pick<
  Level,
  "id" | "type" | "no" | "difficulty" | "timeLimit"
> & {
  effort: number;
  guess: number;
  /** A hash of the board's normal form. */
  key: string;
  level: Pick<Level, "prompt" | "credit" | "data">;
};

/**
 * Puts a level into the reserve. Does nothing when it is already there, so a
 * load that stopped half way can run again; its ID with another board fails.
 */
export function insertLevel(row: LevelRow): Statement {
  const { prompt, credit, data } = row.level;
  return {
    sql: `INSERT INTO levels
  (id, type, no, difficulty, effort, guess, time_limit, key, level)
SELECT ?1, ?2, CAST(?3 AS INTEGER), ?4, CAST(?5 AS REAL), CAST(?6 AS REAL),
  CAST(nullif(?7, '') AS INTEGER), ?8, ?9
WHERE NOT EXISTS (SELECT 1 FROM levels WHERE id = ?1 AND key = ?8)`,
    params: [
      row.id,
      row.type,
      String(row.no),
      row.difficulty,
      String(row.effort),
      String(row.guess),
      String(row.timeLimit ?? ""),
      row.key,
      JSON.stringify({ prompt, credit, data }),
    ],
  };
}

/**
 * Releases the type's next `count` levels, as one batch: at most once a day,
 * and only while `today` is still the database's UTC day, because the picks of
 * a past day must not move.
 */
export function publish(
  type: string,
  today: string,
  count: number,
): Statement[] {
  return [
    {
      sql: `UPDATE levels SET added = ?2
WHERE id IN (
    SELECT id FROM levels WHERE type = ?1 AND added IS NULL
    ORDER BY no LIMIT CAST(?3 AS INTEGER)
  )
  AND ?2 = date('now')
  AND NOT EXISTS (SELECT 1 FROM levels WHERE type = ?1 AND added = ?2)`,
      params: [type, today, String(count)],
    },
    ...refresh(type),
  ];
}

/**
 * Brings the type's row in `level_lists` and the catalogue's version up to
 * date, as one batch. Both follow from the data alone, so running it again
 * repairs a list that was left behind, and changes nothing otherwise.
 */
export function refresh(type: string): Statement[] {
  return [
    {
      // json_patch leaves out a `timeLimit` that is NULL. An entry comes out of
      // the subquery as text, so json() makes it an object again. The parser
      // needs the WHERE before ON CONFLICT.
      sql: `INSERT INTO level_lists (type, rev, list, reserve)
SELECT ?1,
  (SELECT rev + 1 FROM level_lists WHERE type = ''),
  (SELECT json_group_array(json(entry)) FROM (
    SELECT json_patch('{}', json_object(
      'id', id, 'type', type, 'no', no, 'difficulty', difficulty,
      'added', added, 'timeLimit', time_limit, 'guess', guess
    )) AS entry
    FROM levels WHERE type = ?1 AND added IS NOT NULL
    ORDER BY
      CASE difficulty WHEN 'easy' THEN 0 WHEN 'medium' THEN 1
        WHEN 'hard' THEN 2 ELSE 3 END, no
  )),
  (SELECT count(*) FROM levels WHERE type = ?1 AND added IS NULL)
WHERE true
ON CONFLICT (type) DO UPDATE
SET rev = excluded.rev, list = excluded.list, reserve = excluded.reserve
WHERE level_lists.list <> excluded.list
  OR level_lists.reserve <> excluded.reserve`,
      params: [type],
    },
    {
      sql: `UPDATE level_lists
SET rev = (SELECT rev FROM level_lists WHERE type = ?1)
WHERE type = ''
  AND rev < (SELECT rev FROM level_lists WHERE type = ?1)`,
      params: [type],
    },
  ];
}
