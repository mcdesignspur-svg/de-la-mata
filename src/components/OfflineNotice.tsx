import { useEffect, useState } from 'react';

export function useOffline(): boolean {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const update = () => setOffline(navigator.onLine === false);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return offline;
}

export function OfflineNotice() {
  return (
    <div className="offline-notice" role="status">
      <div className="container">
        Estás sin conexión. Lo que ves puede estar desactualizado y se actualizará cuando vuelva la red.
      </div>
    </div>
  );
}
