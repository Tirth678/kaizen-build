import { useEffect, useState } from 'react';
import type { WebContainer } from '@webcontainer/api';

function isAlreadyBootedError(error: unknown) {
  return (
    error instanceof Error &&
    error.message.includes('Only a single WebContainer instance can be booted')
  );
}

export function useWebContainer(enabled = true) {
  const [webcontainer, setWebcontainer] = useState<WebContainer | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    import('../lib/webcontainer')
      .then(({ getWebContainer }) => getWebContainer())
      .then(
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
  }, [enabled]);

  return { webcontainer, error };
}
