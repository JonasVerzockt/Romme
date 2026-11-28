import type { RoundDef, ScoreGame } from '@romme/core';
import { translate, type Language, type MessageKey, type Params } from '@romme/i18n';
import type { Store } from '@romme/storage';

export type Screen =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'game'; id: string }
  | { name: 'round'; id: string; roundIndex: number }
  | { name: 'result'; id: string }
  | { name: 'rules' }
  | { name: 'about' };

export interface AppConfig {
  store: Store;
  /** false if data cannot be kept (no IndexedDB). */
  persistent: boolean;
  /** Rulebook as ready-made HTML per language. */
  rulesHtml: Record<Language, string>;
  version: string;
  sourceUrl: string;
  language: Language;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Central UI state. Screens get it via props; no global singletons. */
export class AppState {
  lang = $state<Language>('en');
  stack = $state.raw<Screen[]>([{ name: 'home' }]);
  games = $state.raw<ScoreGame[]>([]);
  error = $state<string | null>(null);

  constructor(readonly config: AppConfig) {
    this.lang = config.language;
  }

  get screen(): Screen {
    return this.stack[this.stack.length - 1]!;
  }

  t = (key: MessageKey, params?: Params): string => translate(this.lang, key, params);

  roundName = (round: RoundDef | undefined): string => {
    if (!round) return '';
    return round.contract ? this.t(`contract.${round.contract}`) : (round.customName ?? '');
  };

  newId = newId;

  go(screen: Screen): void {
    this.stack = [...this.stack, screen];
  }

  replace(screen: Screen): void {
    this.stack = [...this.stack.slice(0, -1), screen];
  }

  home(): void {
    this.stack = [{ name: 'home' }];
  }

  /** Returns false when there is nothing to go back to (app may close). */
  back(): boolean {
    if (this.stack.length <= 1) return false;
    this.stack = this.stack.slice(0, -1);
    return true;
  }

  game(id: string): ScoreGame | undefined {
    return this.games.find((g) => g.id === id);
  }

  async load(): Promise<void> {
    this.games = await this.config.store.listGames();
  }

  async save(game: ScoreGame): Promise<void> {
    try {
      await this.config.store.saveGame(game);
      const others = this.games.filter((g) => g.id !== game.id);
      this.games = [game, ...others];
    } catch (e) {
      this.error = String(e);
      throw e;
    }
  }

  async remove(id: string): Promise<void> {
    await this.config.store.deleteGame(id);
    this.games = this.games.filter((g) => g.id !== id);
  }

  async setLanguage(lang: Language): Promise<void> {
    this.lang = lang;
    document.documentElement.lang = lang;
    const s = await this.config.store.getSettings();
    await this.config.store.saveSettings({ ...s, language: lang });
  }
}
