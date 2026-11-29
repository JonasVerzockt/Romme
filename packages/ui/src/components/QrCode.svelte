<script lang="ts">
  import qrcode from 'qrcode-generator';

  /** A QR code as SVG (qrcode-generator, MIT). `text` is our own join link. */
  let { text, label }: { text: string; label: string } = $props();

  const svg = $derived.by(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  });
</script>

<div class="qr" role="img" aria-label={label}>
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- generated from our own link, no user HTML -->
  {@html svg}
</div>
