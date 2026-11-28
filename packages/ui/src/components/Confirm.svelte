<script lang="ts">
  import type { AppState } from '../state.svelte';

  let {
    app,
    message,
    confirmLabel,
    danger = false,
    onconfirm,
    oncancel,
  }: {
    app: AppState;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
    onconfirm: () => void;
    oncancel: () => void;
  } = $props();
</script>

<div class="overlay" role="presentation" onclick={oncancel}>
  <div
    class="dialog"
    role="alertdialog"
    aria-modal="true"
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key === 'Escape' && oncancel()}
  >
    <p>{message}</p>
    <div class="row end">
      <button class="secondary" onclick={oncancel}>{app.t('common.cancel')}</button>
      <button class={danger ? 'danger' : 'primary'} onclick={onconfirm}>
        {confirmLabel ?? app.t('common.yes')}
      </button>
    </div>
  </div>
</div>
