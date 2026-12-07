// react-native-reusables: botón. El resto de variantes y estados llega con los
// componentes comunes de #129.
import * as React from 'react';
import { Pressable } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';
import { TextClassContext } from './text';

const buttonVariants = cva(
  'min-h-12 flex-row items-center justify-center gap-2 rounded-md px-5',
  {
    variants: {
      variant: {
        default: 'bg-primary active:bg-primary-pressed',
        ghost: 'active:bg-secondary',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

const buttonTextVariants = cva('font-semibold text-body', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      ghost: 'text-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

type ButtonProps = React.ComponentProps<typeof Pressable> &
  VariantProps<typeof buttonVariants>;

export function Button({ className, variant, ...props }: ButtonProps) {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <Pressable
        role="button"
        className={cn(
          buttonVariants({ variant }),
          props.disabled && 'opacity-50',
          className,
        )}
        {...props}
      />
    </TextClassContext.Provider>
  );
}
