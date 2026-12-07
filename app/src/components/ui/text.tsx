// react-native-reusables: texto con la fuente y el color del tema.
import * as React from 'react';
import { Text as RNText } from 'react-native';
import { cn } from '../../lib/utils';

/** Un contenedor (p. ej. `Button`) fija las clases de su texto. */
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
