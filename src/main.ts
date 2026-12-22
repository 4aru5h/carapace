import '@fontsource-variable/host-grotesk/wght.css';
import './styles.css';
import { booking } from './booking';
import { proof } from './proof';
import { fake } from './fake';
import { sides } from './sides';
import { caliper, dock, printer, stub, vine } from './ui';
import { voice } from './voice';
import { startWorld } from './world';

document.documentElement.classList.add('js');
dock();
voice();
fake();
sides();
caliper();
vine();
printer();
stub();
booking();
proof();

// the words paint first; the shell is built once they are on screen
requestAnimationFrame(() => setTimeout(startWorld));
