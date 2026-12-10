import { useEffect, useState } from 'react';
import { Booth, KioskPage, Message } from './Kiosk';
import { readDesktopConnection } from './client';

export default function DesktopKiosk() {
  const [connection, setConnection] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void readDesktopConnection().then(setConnection).catch((failure) => setError(failure.message));
  }, []);

  if (!connection) return <KioskPage customer title="Đang mở Photo Booth…"><Message error={error} /></KioskPage>;
  return <Booth initialOrigin={connection.origin} />;
}
