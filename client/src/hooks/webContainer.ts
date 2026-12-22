import { useEffect, useState } from 'react';
import type { WebContainer } from '@webcontainer/api';
import { getWebContainer } from '../lib/webcontainer';

function isAlreadyBootedError(error: unknown) {
  return (
    error instanceof Error &&
    error.message.includes('Only a single WebContainer instance can be booted')
  );
}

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
        if (active && !isAlreadyBootedError(bootError)) {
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

