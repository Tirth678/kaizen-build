import { useEffect, useState } from 'react';
import type { WebContainer } from '@webcontainer/api';
import { getWebContainer } from '../lib/webcontainer';

export function useWebContainer() {
  const [webcontainer, setWebcontainer] = useState<WebContainer | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getWebContainer().then(
      (instance) => {
        if (active) setWebcontainer(instance);
      },
      (bootError: unknown) => {
        if (active) {
          setError(
            bootError instanceof Error
              ? bootError.message
              : 'Could not start the WebContainer.',
          );
        }
      },
    );

    return () => {
      active = false;
    };
  }, []);

  return { webcontainer, error };
}

