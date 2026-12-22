import { memo, type ComponentType } from 'react';

export function genericMemo<Props extends object>(
  component: ComponentType<Props>,
  propsAreEqual?: (prevProps: Readonly<Props>, nextProps: Readonly<Props>) => boolean,
) {
  return memo(component, propsAreEqual);
}