import * as React from 'react';
import { Linking } from 'react-native';
import { ExternalLink, MessageSquare } from 'lucide-react-native';
import { supportNumber, supportUrl } from '../lib/support';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

export function SupportButton({ serviceId }: { serviceId?: string }) {
  const [failed, setFailed] = React.useState(false);
  const url = supportUrl(serviceId);
  if (!url) return null;

  const write = async () => {
    setFailed(false);
    try {
      await Linking.openURL(url);
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      {failed && (
        <Alert variant="danger">
          {`No pudimos abrir WhatsApp. Escriba al +${supportNumber()}.`}
        </Alert>
      )}
      <Button variant="outline" onPress={() => void write()}>
        <Icon as={MessageSquare} />
        <Text>Escribir a Destrabe</Text>
        <Icon as={ExternalLink} size={18} />
      </Button>
    </>
  );
}
