import * as React from 'react';
import { Linking } from 'react-native';
import { MessageCircle } from 'lucide-react-native';
import { supportNumber, supportUrl } from '../lib/support';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

export function SupportButton() {
  const [failed, setFailed] = React.useState(false);

  const url = supportUrl();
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
        <Icon as={MessageCircle} />
        <Text>Escribir a Destrabe</Text>
      </Button>
    </>
  );
}
