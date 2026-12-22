import '@fontsource-variable/host-grotesk/wght.css';
import './styles.css';
import { booking } from './booking';
import { proof } from './proof';
import { caliper, dock, printer, versus } from './ui';
import { startWorld } from './world';

document.documentElement.classList.add('js');
// the pinned scenes take their full height at once, so a reload or a link lands where it should
if (document.querySelector('[data-shell]')) document.documentElement.classList.add('is-gl');
dock();
caliper();
versus();
printer();
booking();
proof();

// the words paint first; the shell is built once they are on screen
requestAnimationFrame(() => setTimeout(() => {
  startWorld();
}));
