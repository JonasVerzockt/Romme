<script lang="ts">
  import { play, type Suit } from '@romme/core';

  /**
   * One playing card in the app's own design: large corner index, simple
   * face cards, one joker motif, back in the app green.
   * `colors`: classic black/red, or four colours for colour-blind players.
   */
  let {
    card,
    faceDown = false,
    colors = 'classic',
    faces = 'own',
    lang = 'de',
    label,
    standsFor = null,
  }: {
    card: play.CardId | null;
    faceDown?: boolean;
    colors?: 'classic' | 'four';
    /** 'classic': picture cards from Vector-Playing-Cards (public domain). */
    faces?: 'own' | 'classic';
    lang?: string;
    label?: string;
    /** On the table: the card a joker stands for, shown on it (e.g. "7♥"). */
    standsFor?: { suit: Suit; rank: string } | null;
  } = $props();

  const SUIT_LETTER: Record<Suit, string> = { clubs: 'C', spades: 'S', hearts: 'H', diamonds: 'D' };
  /** File of the classic picture card (two joker motifs, alternating). */
  const classicFile = $derived.by(() => {
    if (card === null) return null;
    const pc = play.cardOf(card);
    return pc.joker ? `Joker${(card % 2) + 1}.png` : `${pc.rank}${SUIT_LETTER[pc.suit!]}.png`;
  });

  const SYMBOL: Record<Suit, string> = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' };
  const FACE_DE: Record<string, string> = { J: 'B', Q: 'D', K: 'K', A: 'A' };
  const FOUR: Record<Suit, string> = {
    clubs: 'var(--card-clubs)',
    spades: 'var(--card-black)',
    hearts: 'var(--card-red)',
    diamonds: 'var(--card-diamonds)',
  };

  const c = $derived(card === null ? null : play.cardOf(card));
  const color = $derived.by(() => {
    if (!c || c.joker) return 'var(--card-joker)';
    if (colors === 'four') return FOUR[c.suit!];
    return c.suit === 'hearts' || c.suit === 'diamonds' ? 'var(--card-red)' : 'var(--card-black)';
  });
  const index = $derived(c && !c.joker ? (lang === 'de' ? (FACE_DE[c.rank!] ?? c.rank!) : c.rank!) : '');
  const symbol = $derived(c && !c.joker ? SYMBOL[c.suit!] : '★');
  const stands = $derived.by(() => {
    if (!c?.joker || !standsFor) return null;
    const idx = lang === 'de' ? (FACE_DE[standsFor.rank] ?? standsFor.rank) : standsFor.rank;
    const col =
      colors === 'four'
        ? FOUR[standsFor.suit]
        : standsFor.suit === 'hearts' || standsFor.suit === 'diamonds'
          ? 'var(--card-red)'
          : 'var(--card-black)';
    return { text: `${idx}${SYMBOL[standsFor.suit]}`, color: col };
  });
  const isFace = $derived(!!c && !c.joker && ['J', 'Q', 'K'].includes(c.rank!));
</script>

{#if faces === 'classic' && !faceDown && classicFile}
  <img class="playing-card classic" src={`./cards-classic/${classicFile}`} alt={label ?? ''} draggable="false" />
{:else}
<svg viewBox="0 0 64 92" class="playing-card" role="img" aria-label={label}>
  {#if faceDown || !c}
    <rect width="64" height="92" rx="7" fill="var(--card-back)" />
    <rect x="5" y="5" width="54" height="82" rx="4" fill="none" stroke="#fff" stroke-opacity=".5" />
    <text x="32" y="55" font-size="22" text-anchor="middle" fill="#fff" fill-opacity=".85" font-weight="800">R</text>
  {:else}
    <rect width="64" height="92" rx="7" fill="var(--card-face)" />
    {#if c.joker}
      <text x="6" y="20" font-size="18" font-weight="800" fill={color}>★</text>
      <text x="7" y="33" font-size="8" font-weight="800" fill={color}>J</text>
      <text x="34" y="60" font-size="32" text-anchor="middle" fill={color}>★</text>
      <text x="32" y="82" font-size="9" font-weight="700" letter-spacing="1" text-anchor="middle" fill={color}>JOKER</text>
    {:else}
      <text x="5" y="20" font-size={index === '10' ? 15 : 18} font-weight="800" letter-spacing="-1" fill={color}>{index}</text>
      <text x="6" y="37" font-size="16" fill={color}>{symbol}</text>
      {#if isFace}
        <rect x="17" y="30" width="38" height="52" rx="4" fill="none" stroke={color} stroke-width="1.5" />
        <text x="36" y="62" font-size="22" font-weight="800" text-anchor="middle" fill={color}>{index}</text>
        <text x="36" y="75" font-size="10" text-anchor="middle" fill={color}>{symbol}</text>
      {:else}
        <text x="37" y="70" font-size="32" text-anchor="middle" fill={color}>{symbol}</text>
      {/if}
    {/if}
  {/if}
</svg>
{/if}
{#if stands}
  <span class="stands-for" style:color={stands.color} title={stands.text}>{stands.text}</span>
{/if}
