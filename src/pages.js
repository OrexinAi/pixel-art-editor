import './styles/pages.css';
import { initStaticPageAds } from './ui/ads.js';

try {
  const theme = localStorage.getItem('dottheme');
  if (theme === 'dark' || theme === 'light') {
    document.documentElement.setAttribute('data-theme', theme);
  }
} catch {
  // ignore
}

initStaticPageAds();
