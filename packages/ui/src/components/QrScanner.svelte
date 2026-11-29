<script lang="ts">
  import jsQR from 'jsqr';
  import { onDestroy, onMount } from 'svelte';

  /** Reads a QR code with the camera (getUserMedia + jsQR, Apache-2.0). */
  let { onresult, onerror }: { onresult: (text: string) => void; onerror: (reason: 'denied' | 'unavailable') => void } = $props();

  let video: HTMLVideoElement;
  let stream: MediaStream | null = null;
  let frame = 0;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;

  function stop() {
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  }

  function scan() {
    if (!stream || !canvas || video.readyState < 2) {
      frame = requestAnimationFrame(scan);
      return;
    }
    const w = video.videoWidth;
    const h = video.videoHeight;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(video, 0, 0, w, h);
    const hit = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
    if (hit?.data) {
      stop();
      onresult(hit.data);
      return;
    }
    frame = requestAnimationFrame(scan);
  }

  onMount(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return onerror('unavailable');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = stream;
      await video.play();
      frame = requestAnimationFrame(scan);
    } catch (e) {
      onerror((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'unavailable');
    }
  });
  onDestroy(stop);
</script>

<!-- svelte-ignore a11y_media_has_caption -->
<video bind:this={video} class="scanner" playsinline muted></video>
