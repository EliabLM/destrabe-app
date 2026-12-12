import * as React from 'react';
import { Text as RNText } from 'react-native';
import { cn } from '../../lib/utils';

export const TextClassContext = React.createContext<string | undefined>(
  undefined,
);

export function Text({
  className,
  ...props
}: React.ComponentProps<typeof RNText>) {
  const inherited = React.useContext(TextClassContext);
  return (
    <RNText
      className={cn(
        'font-sans text-body text-foreground',
        inherited,
        className,
      )}
      {...props}
    />
  );
}
