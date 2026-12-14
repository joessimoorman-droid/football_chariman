import { useSyncExternalStore } from 'react';

// Club and player pages open from anywhere (league tables, fixtures, results,
// cup ties, a player's history) and stack on top of each other, so a small
// store lets any screen open one without threading callbacks through props.

export type Page = { kind: 'club'; id: number } | { kind: 'player'; id: number };

let stack: Page[] = [];
const listeners = new Set<() => void>();

function set(next: Page[]) {
  stack = next;
  for (const l of listeners) l();
}

export function openClub(id: number): void {
  set([...stack, { kind: 'club', id }]);
}

export function openPlayer(id: number): void {
  set([...stack, { kind: 'player', id }]);
}

export function backPage(): void {
  set(stack.slice(0, -1));
}

export function closePages(): void {
  if (stack.length) set([]);
}

export function usePages(): Page[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => stack,
  );
}
