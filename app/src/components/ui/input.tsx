// react-native-reusables: Input, Textarea y Label del Design en un campo.
import * as React from 'react';
import { TextInput, View } from 'react-native';
import { CircleAlert } from 'lucide-react-native';
import { cn } from '../../lib/utils';
import { Icon } from './icon';
import { Text } from './text';

type InputProps = React.ComponentProps<typeof TextInput> & {
  /** Siempre visible, arriba del campo. */
  label: string;
  help?: string;
  /** Reemplaza a la ayuda. */
  error?: string | null;
  /** Texto fijo antes de lo escrito: `+57`, `$`. */
  prefix?: string;
  /** Muestra `escritos/counter`. No corta el texto: el error lo decide quien llama. */
  counter?: number;
  disabled?: boolean;
  inputClassName?: string;
};

export function Input({
  label,
  help,
  error,
  prefix,
  counter,
  disabled = false,
  className,
  inputClassName,
  multiline,
  onFocus,
  onBlur,
  value,
  ...props
}: InputProps) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View className={cn('gap-1.5', className)}>
      <View className="flex-row justify-between gap-2">
        <Text className="font-semibold text-body-sm">{label}</Text>
        {counter != null && (
          <Text className="text-caption text-muted-foreground">
            {value?.length ?? 0}/{counter}
          </Text>
        )}
      </View>
      <View
        className={cn(
          'min-h-12 flex-row overflow-hidden rounded-md border border-input bg-card',
          focused && 'border-2 border-ring',
          error && 'border-2 border-destructive',
          disabled && 'border-border bg-muted',
        )}
      >
        {prefix && (
          <View className="justify-center border-r border-border bg-muted px-3.5">
            <Text className="font-semibold text-h3">{prefix}</Text>
          </View>
        )}
        <TextInput
          accessibilityLabel={label}
          {...props}
          value={value}
          multiline={multiline}
          editable={!disabled}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          className={cn(
            'flex-1 px-3.5 font-sans text-body text-foreground placeholder:text-disabled-foreground',
            multiline && 'min-h-24 py-3',
            disabled && 'text-disabled-foreground',
            inputClassName,
          )}
          textAlignVertical={multiline ? 'top' : 'center'}
        />
      </View>
      {error ? (
        <View
          accessibilityLiveRegion="polite"
          className="flex-row items-start gap-1.5"
        >
          <Icon as={CircleAlert} size={16} className="text-danger-foreground" />
          <Text className="flex-1 font-medium text-caption text-danger-foreground">
            {error}
          </Text>
        </View>
      ) : (
        help && (
          <Text className="text-caption text-muted-foreground">{help}</Text>
        )
      )}
    </View>
  );
}
