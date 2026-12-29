// The shop's videos: silent, playing only while on the screen. A tap stops or starts one.
const saver = navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
const clips = [...document.querySelectorAll('.clip')].map((button) => ({ button, video: button.querySelector('video'), stopped: saver, visible: false }));

const play = (clip) => { clip.video.muted = true; clip.video.play().catch(() => { /* battery saver: the play sign stays, a tap starts it */ }); };
const watcher = new IntersectionObserver((changes) => changes.forEach(({ target, isIntersecting }) => {
  const clip = clips.find((c) => c.button === target);
  clip.visible = isIntersecting;
  if (!isIntersecting) clip.video.pause(); else if (!clip.stopped) play(clip);
}), { threshold: 0.6 });

for (const clip of clips) {
  const name = clip.button.getAttribute('aria-label').replace('Play video: ', '');
  const show = () => { const on = !clip.video.paused; clip.button.classList.toggle('playing', on); clip.button.setAttribute('aria-label', `${on ? 'Stop' : 'Play'} video: ${name}`); };
  clip.video.addEventListener('play', show); clip.video.addEventListener('pause', show);
  clip.button.addEventListener('click', () => { clip.stopped = !clip.video.paused; if (clip.stopped) clip.video.pause(); else play(clip); });
  watcher.observe(clip.button);
}
document.addEventListener('visibilitychange', () => clips.forEach((c) => { if (document.hidden) c.video.pause(); else if (c.visible && !c.stopped) play(c); }));
