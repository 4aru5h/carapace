import '@fontsource-variable/host-grotesk/wght.css';
import './styles.css';
import { startHero } from './fx/hero';
import { startSpecimen } from './fx/specimen';
import { menu, nav, terms, receipt, night } from './ui';
import { booking } from './booking';
import { proof } from './proof';

document.documentElement.classList.add('js');
menu();
nav();
terms();
receipt();
night();
booking();
proof();

const hero = document.querySelector<HTMLElement>('[data-hero]');
if (hero) startHero(hero);
const specimen = document.querySelector<HTMLElement>('[data-specimen]');
if (specimen) startSpecimen(specimen);
