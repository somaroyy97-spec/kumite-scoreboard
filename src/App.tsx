import { useEffect, useState } from 'react';
import { OperatorConsole } from './components/OperatorConsole';
import { SpectatorDisplay } from './components/SpectatorDisplay';

function isDisplayRoute(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '');
  return normalized === '/display';
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const onDisplay = isDisplayRoute(pathname);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Update document title per route
  useEffect(() => {
    document.title = onDisplay
      ? 'KUMITE Display — Synchronized Spectator Scoreboard'
      : 'KUMITE Scoreboard — Karate Sparring Console & Display';
  }, [onDisplay]);

  if (onDisplay) {
    return <SpectatorDisplay />;
  }

  return <OperatorConsole />;
}
