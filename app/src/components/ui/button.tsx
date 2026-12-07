// react-native-reusables: botón del Design (siete variantes).
import * as React from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';
import { TextClassContext } from './text';

const buttonVariants = cva(
  'flex-row items-center justify-center gap-2 rounded-md border-2 border-transparent focus:border-ring',
  {
    variants: {
      variant: {
        default: 'bg-primary active:bg-primary-pressed',
        asfalto: 'bg-asfalto active:opacity-90',
        secondary: 'bg-secondary active:opacity-80',
        outline: 'border-input bg-card active:bg-secondary',
        ghost: 'active:bg-secondary',
        destructive: 'bg-destructive active:opacity-90',
        'destructive-outline':
          'border-danger-foreground bg-card active:bg-danger',
      },
      size: {
        default: 'min-h-12 px-5',
        lg: 'min-h-14 px-5',
        sm: 'min-h-touch px-3.5',
        icon: 'size-11',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

const buttonTextVariants = cva('text-center font-semibold text-body', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      asfalto: 'text-card',
      secondary: 'text-foreground',
      outline: 'text-foreground',
      ghost: 'text-foreground',
      destructive: 'text-destructive-foreground',
      'destructive-outline': 'text-danger-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

type ButtonProps = Omit<React.ComponentProps<typeof Pressable>, 'children'> &
  VariantProps<typeof buttonVariants> & {
    children?: React.ReactNode;
    /** Muestra el indicador y no responde. El texto («Enviando…») lo pone quien llama. */
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const off = Boolean(disabled) || loading;
  const textClass = cn(
    buttonTextVariants({ variant }),
    off && 'text-disabled-foreground',
  );
  return (
    <TextClassContext.Provider value={textClass}>
      <Pressable
        role="button"
        {...props}
        disabled={off}
        accessibilityState={{ disabled: off, busy: loading }}
        className={cn(
          buttonVariants({ variant, size }),
          off && 'border-transparent bg-secondary',
          className,
        )}
      >
        {loading && (
          <ActivityIndicator
            testID="button-spinner"
            className="text-disabled-foreground"
          />
        )}
        {children}
      </Pressable>
    </TextClassContext.Provider>
  );
}
