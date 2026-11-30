// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Automatic matchmaking by rating (phase 3.5). Pure logic without sockets:
 * the WebSocket layer calls these methods and `tick(now)` once a second.
 *
 * - A ticket is one player or a group of up to 3 mutual friends.
 * - Tickets match on list (standard / robber rummy), mode (live / leisurely),
 *   number of players and time per turn ("any time" relaxes the last one).
 * - The rating range widens: ±300, +100 every 30 s (leisurely: every hour),
 *   no limit after 3 minutes (leisurely: 24 hours).
 * - Found: everyone accepts within 20 s (leisurely: 30 minutes). Whoever
 *   declines or does not answer leaves the search with their group; the
 *   others search on. 3 declines in 10 minutes lock the search for 5 minutes.
 */

export type MatchList = 'standard' | 'robber';
export type MatchMode = 'live' | 'slow';

export const MATCH = {
  baseRange: 300,
  rangeStep: 100,
  liveStepMs: 30_000,
  liveUnlimitedMs: 3 * 60_000,
  slowStepMs: 60 * 60_000,
  slowUnlimitedMs: 24 * 60 * 60_000,
  liveAcceptMs: 20_000,
  slowAcceptMs: 30 * 60_000,
  /** Leisurely searches end after this long. */
  slowMaxMs: 24 * 60 * 60_000,
  declinesForLock: 3,
  declineWindowMs: 10 * 60_000,
  lockMs: 5 * 60_000,
  maxGroup: 3,
} as const;

export interface SearchRequest {
  list: MatchList;
  mode: MatchMode;
  /** Acceptable numbers of players, 2–6. */
  counts: number[];
  /** Live: seconds per turn; leisurely: hours per turn. */
  turn: number;
  /** Also match other turn times. */
  anyTime: boolean;
}

export interface Ticket extends SearchRequest {
  id: string;
  /** Founder first. */
  members: string[];
  /** Average shown rating of the members in this list. */
  value: number;
  createdAt: number;
  /** In a proposed match right now. */
  matchId: string | null;
}

export interface Match {
  id: string;
  tickets: Ticket[];
  players: string[];
  list: MatchList;
  mode: MatchMode;
  turn: number;
  accepted: Set<string>;
  deadline: number;
}

export interface MatchEvents {
  /** Search state of these users changed (send them their state). */
  changed(userIds: string[]): void;
  /** A match was found: ask everyone to accept. */
  proposed(match: Match): void;
  /** Everyone accepted: open the table and start. */
  ready(match: Match): void;
  /** Never together (blocked in either direction). */
  blocked(a: string, b: string): boolean;
}

export class MatchFailure extends Error {
  constructor(readonly code: 'search_locked' | 'already_searching' | 'not_found' | 'invalid_search') {
    super(code);
  }
}

export class Matchmaker {
  private readonly tickets = new Map<string, Ticket>();
  private readonly matches = new Map<string, Match>();
  private readonly declines = new Map<string, number[]>();
  private readonly locks = new Map<string, number>();
  private next = 1;

  constructor(private readonly events: MatchEvents) {}

  ticketOf(userId: string): Ticket | undefined {
    return [...this.tickets.values()].find((t) => t.members.includes(userId));
  }

  matchOf(userId: string): Match | undefined {
    return [...this.matches.values()].find((m) => m.players.includes(userId));
  }

  lockedUntil(userId: string, now: number): number | null {
    const until = this.locks.get(userId);
    return until !== undefined && until > now ? until : null;
  }

  all(): Ticket[] {
    return [...this.tickets.values()];
  }

  /** Allowed distance in rating for this ticket now (Infinity = any). */
  range(t: Ticket, now: number): number {
    const age = now - t.createdAt;
    if (t.mode === 'live') {
      return age >= MATCH.liveUnlimitedMs ? Infinity : MATCH.baseRange + MATCH.rangeStep * Math.floor(age / MATCH.liveStepMs);
    }
    return age >= MATCH.slowUnlimitedMs ? Infinity : MATCH.baseRange + MATCH.rangeStep * Math.floor(age / MATCH.slowStepMs);
  }

  search(members: string[], req: SearchRequest, value: number, now: number): Ticket {
    const counts = [...new Set(req.counts)].filter((n) => Number.isInteger(n) && n >= 2 && n <= 6).sort();
    if (!members.length || members.length > MATCH.maxGroup || !counts.length || counts.every((n) => n < members.length)) {
      throw new MatchFailure('invalid_search');
    }
    for (const u of members) {
      if (this.lockedUntil(u, now)) throw new MatchFailure('search_locked');
      if (this.ticketOf(u) || this.matchOf(u)) throw new MatchFailure('already_searching');
    }
    const ticket: Ticket = { ...req, counts, id: `s${this.next++}`, members: [...members], value, createdAt: now, matchId: null };
    this.tickets.set(ticket.id, ticket);
    this.events.changed(members);
    return ticket;
  }

  /** Stop searching (the whole group); also leaves a proposed match. */
  cancel(userId: string, now: number): void {
    const t = this.ticketOf(userId);
    if (!t) return;
    if (t.matchId) this.decline(t.matchId, userId, now, false);
    else {
      this.tickets.delete(t.id);
      this.events.changed(t.members);
    }
  }

  accept(matchId: string, userId: string): void {
    const m = this.matches.get(matchId);
    if (!m || !m.players.includes(userId)) throw new MatchFailure('not_found');
    m.accepted.add(userId);
    if (m.players.every((p) => m.accepted.has(p))) {
      this.matches.delete(m.id);
      for (const t of m.tickets) this.tickets.delete(t.id);
      this.events.ready(m);
    }
    this.events.changed(m.players);
  }

  /** Declining (or not answering): out with the group; counts towards the lock unless `penalty` is false. */
  decline(matchId: string, userId: string, now: number, penalty = true): void {
    const m = this.matches.get(matchId);
    if (!m || !m.players.includes(userId)) throw new MatchFailure('not_found');
    this.matches.delete(m.id);
    if (penalty) this.countDecline(userId, now);
    for (const t of m.tickets) {
      if (t.members.includes(userId)) this.tickets.delete(t.id);
      else t.matchId = null; // the others search on, keeping their place
    }
    this.events.changed(m.players);
  }

  private countDecline(userId: string, now: number) {
    const recent = [...(this.declines.get(userId) ?? []), now].filter((t) => now - t < MATCH.declineWindowMs);
    this.declines.set(userId, recent);
    if (recent.length >= MATCH.declinesForLock) {
      this.locks.set(userId, now + MATCH.lockMs);
      this.declines.delete(userId);
    }
  }

  /** A live player lost the connection: out of the search at once. */
  disconnected(userId: string, now: number): void {
    const t = this.ticketOf(userId);
    if (t?.mode === 'live') this.cancel(userId, now);
  }

  tick(now: number): void {
    // Unanswered proposals count as declined.
    for (const m of [...this.matches.values()]) {
      if (now >= m.deadline) {
        const silent = m.players.filter((p) => !m.accepted.has(p));
        this.matches.delete(m.id);
        for (const u of silent) this.countDecline(u, now);
        for (const t of m.tickets) {
          if (t.members.some((u) => silent.includes(u))) this.tickets.delete(t.id);
          else t.matchId = null;
        }
        this.events.changed(m.players);
      }
    }
    // Leisurely searches end after 24 hours.
    for (const t of [...this.tickets.values()]) {
      if (t.mode === 'slow' && !t.matchId && now - t.createdAt >= MATCH.slowMaxMs) {
        this.tickets.delete(t.id);
        this.events.changed(t.members);
      }
    }
    this.findMatches(now);
  }

  /** Oldest tickets first; larger tables first for each ticket. */
  private findMatches(now: number) {
    const waiting = () => [...this.tickets.values()].filter((t) => !t.matchId).sort((a, b) => a.createdAt - b.createdAt);
    for (const first of waiting()) {
      if (first.matchId) continue;
      for (const n of [...first.counts].sort((a, b) => b - a)) {
        const group = this.fill(first, n, waiting(), now);
        if (group) {
          this.propose(group, now);
          break;
        }
      }
    }
  }

  private compatible(a: Ticket, b: Ticket, now: number): boolean {
    if (a.list !== b.list || a.mode !== b.mode) return false;
    if (a.turn !== b.turn && !(a.anyTime && b.anyTime)) return false;
    const d = Math.abs(a.value - b.value);
    if (d > this.range(a, now) || d > this.range(b, now)) return false;
    return !a.members.some((x) => b.members.some((y) => this.events.blocked(x, y) || this.events.blocked(y, x)));
  }

  /** Tickets that together make exactly n players, all compatible with each other. */
  private fill(first: Ticket, n: number, pool: Ticket[], now: number): Ticket[] | null {
    if (first.members.length > n) return null;
    const chosen = [first];
    let size = first.members.length;
    for (const t of pool) {
      if (size === n) break;
      if (t === first || t.matchId || !t.counts.includes(n) || size + t.members.length > n) continue;
      if (chosen.every((c) => this.compatible(c, t, now))) {
        chosen.push(t);
        size += t.members.length;
      }
    }
    return size === n ? chosen : null;
  }

  private propose(tickets: Ticket[], now: number) {
    const mode = tickets[0]!.mode;
    const match: Match = {
      id: `m${this.next++}`,
      tickets,
      players: tickets.flatMap((t) => t.members),
      list: tickets[0]!.list,
      mode,
      turn: this.chooseTurn(tickets),
      accepted: new Set(),
      deadline: now + (mode === 'live' ? MATCH.liveAcceptMs : MATCH.slowAcceptMs),
    };
    for (const t of tickets) t.matchId = match.id;
    this.matches.set(match.id, match);
    this.events.proposed(match);
    this.events.changed(match.players);
  }

  /** The most frequent choice (per player), on a tie the longer one. */
  private chooseTurn(tickets: Ticket[]): number {
    const votes = new Map<number, number>();
    for (const t of tickets) votes.set(t.turn, (votes.get(t.turn) ?? 0) + t.members.length);
    return [...votes.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]![0];
  }
}
