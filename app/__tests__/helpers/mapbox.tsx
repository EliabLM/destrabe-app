import React from 'react';
import { View, type ViewProps } from 'react-native';

type Props = ViewProps & Record<string, unknown>;

const stub = (testID: string) =>
  function Stub(props: Props) {
    return <View {...props} testID={testID} />;
  };

export default {
  setAccessToken: () => {},
  MapView: stub('mapbox-map'),
  Camera: stub('mapbox-camera'),
  PointAnnotation: stub('mapbox-pin'),
  ShapeSource: stub('mapbox-shape'),
  FillLayer: stub('mapbox-fill'),
  LineLayer: stub('mapbox-line'),
};
