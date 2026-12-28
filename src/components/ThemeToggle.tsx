import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { IconButton } from '../ui';

// index.html sets the class before the first paint. The class is the state, so
// the two buttons (top bar on a phone, sidebar on a desktop) always agree.
const root = document.documentElement;
const isDark = () => root.classList.contains('dark');
const subscribe = (f: () => void) => {
  const seen = new MutationObserver(f);
  seen.observe(root, { attributeFilter: ['class'] });
  return () => seen.disconnect();
};

export default function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark);
  const flip = () => {
    root.classList.toggle('dark', !dark);
    try {
      localStorage.setItem('xutil-theme', dark ? 'light' : 'dark');
    } catch {
      // Preference just will not persist.
    }
  };
  return (
    <IconButton label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={flip}>
      {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
    </IconButton>
  );
}
