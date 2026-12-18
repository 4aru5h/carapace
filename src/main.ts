import '@fontsource-variable/host-grotesk/wght.css';
import './styles.css';
import { intro } from './fx/intro';
import { startHero } from './fx/hero';
import { startSpecimen } from './fx/specimen';
import { menu, nav, terms, receipt, night } from './ui';

const root = document.documentElement;
root.classList.add('js');
menu();
nav();
terms();
receipt();
night();

const heroEl = document.querySelector<HTMLElement>('[data-hero]');
const hero = heroEl ? startHero(heroEl) : null;
const specimen = document.querySelector<HTMLElement>('[data-specimen]');
if (specimen) startSpecimen(specimen);

intro().then(() => {
  root.classList.add('is-ready');
  setTimeout(() => hero?.start(), 650);
});
