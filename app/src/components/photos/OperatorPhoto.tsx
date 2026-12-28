import * as React from 'react';
import { Image, View } from 'react-native';
import { Truck } from 'lucide-react-native';
import { operatorPhotoSource } from '../../lib/apiPhotos';
import { cn } from '../../lib/utils';
import { Icon } from '../ui/icon';

interface OperatorPhotoProps {
  operatorId: string;
  version?: string | null;
  className?: string;
}

export function OperatorPhoto({
  operatorId,
  version,
  className,
}: OperatorPhotoProps) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [operatorId, version]);
  const frame = cn(
    'overflow-hidden rounded-lg border border-border bg-muted',
    className,
  );
  if (failed) {
    return (
      <View
        accessibilityLabel="Grúa sin foto"
        className={cn(frame, 'items-center justify-center')}
      >
        <Icon as={Truck} className="text-muted-foreground" />
      </View>
    );
  }
  return (
    <View className={frame}>
      <Image
        testID="operator-photo"
        accessibilityLabel="Foto de la grúa"
        source={operatorPhotoSource(operatorId, version)}
        className="size-full"
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
    </View>
  );
}
