export const ROOM_CHOICES = ['ghost-vault', 'access-breach', 'payload-lab', 'phantom-premium', 'neural-overload'];
export const COMMANDS = [{
  name: 'swarm', description: 'Sentinel Swarm', options: [
    { type: 1, name: 'start', description: 'Start a round in a room', options: [{ type: 3, name: 'room', description: 'Which room', required: true, choices: ROOM_CHOICES.map((r) => ({ name: r, value: r })) }] },
    { type: 1, name: 'results', description: 'Show the live leaderboard' },
  ],
}];
/** Pure routing so it can be tested without Discord. Returns the action to run, or null. */
export function route(i: any): { kind: 'ping' } | { kind: 'start'; room: string } | { kind: 'results' } | null {
  if (i?.type === 1) return { kind: 'ping' };
  if (i?.type !== 2 || i?.data?.name !== 'swarm') return null;
  const sub = i.data.options?.[0];
  if (sub?.name === 'start') { const room = sub.options?.find((o: any) => o.name === 'room')?.value; return ROOM_CHOICES.includes(room) ? { kind: 'start', room } : null; }
  if (sub?.name === 'results') return { kind: 'results' };
  return null;
}
export const noMentions = { parse: [] as string[] };
