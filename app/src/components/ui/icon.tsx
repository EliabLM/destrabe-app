// react-native-reusables: icono de lucide que acepta clases (`text-…`, `size-…`).
import * as React from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import { cn } from '../../lib/utils';

type IconProps = LucideProps & { as: LucideIcon };

function IconImpl({ as: Component, ...props }: IconProps) {
  return <Component {...props} />;
}

cssInterop(IconImpl, {
  className: {
    target: 'style',
    nativeStyleToProp: { height: 'size', width: 'size' },
  },
});

/** Trazo de 2 px y tamaños 16, 20 (por defecto) o 24, como pide el Design. */
export function Icon({ className, size = 20, ...props }: IconProps) {
  return (
    <IconImpl
      className={cn('text-foreground', className)}
      size={size}
      {...props}
    />
  );
}
