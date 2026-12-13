export function when(ts: number): string {
  return new Date(ts).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function progress(season: number, week: number): string {
  return `Season ${season}/${String(season + 1).slice(2)}, week ${week + 1}`;
}
